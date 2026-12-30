import {useCallback, useEffect, useRef, useState} from 'react';

export type BluetoothStatus =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export interface ConnectedScooterInfo {
  id: string;
  name: string;
  batteryPct: number | null;
  manufacturer: string | null;
  modelNumber: string | null;
  firmware: string | null;
  hardwareRevision: string | null;
  serialNumber: string | null;
  services: string[];
  connectedAt: number;
}

export interface KnownBluetoothDevice {
  id: string;
  name: string;
}

// Broad set of standard & commonly used BLE services across Suzuki, other
// motorcycles/scooters, EV dashes, speed sensors, BLE UART accessories, and OBD-II dongles.
const OPTIONAL_SERVICES: Array<string | number> = [
  'battery_service',
  'device_information',
  'generic_access',
  'generic_attribute',
  'cycling_speed_and_cadence',
  'current_time',
  'environmental_sensing',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e', // Nordic UART Service (dash/telemetry modules)
  '0000ffe0-0000-1000-8000-00805f9b34fb', // HM-10 / transparent BLE serial
  '0000fff0-0000-1000-8000-00805f9b34fb', // Common BLE scooter/OBD service
  '000018f0-0000-1000-8000-00805f9b34fb', // Common ELM327 / BLE OBD-II service
];

const KNOWN_SERVICES: Record<string, string> = {
  '00001800-0000-1000-8000-00805f9b34fb': 'Generic Access',
  '00001801-0000-1000-8000-00805f9b34fb': 'Generic Attribute',
  '00001805-0000-1000-8000-00805f9b34fb': 'Current Time',
  '0000180a-0000-1000-8000-00805f9b34fb': 'Device Information',
  '0000180f-0000-1000-8000-00805f9b34fb': 'Battery Service',
  '00001816-0000-1000-8000-00805f9b34fb': 'Speed & Cadence',
  '0000181a-0000-1000-8000-00805f9b34fb': 'Environmental Sensing',
  '000018f0-0000-1000-8000-00805f9b34fb': 'BLE OBD-II',
  '0000ffe0-0000-1000-8000-00805f9b34fb': 'BLE Serial (FFE0)',
  '0000fff0-0000-1000-8000-00805f9b34fb': 'Vendor BLE Service (FFF0)',
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e': 'Nordic UART',
};

export function formatServiceUuid(uuid: string): string {
  return KNOWN_SERVICES[uuid.toLowerCase()] ?? uuid;
}

function decodeText(view: DataView): string {
  try {
    return new TextDecoder('utf-8').decode(view).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

async function readOptionalString(
  svc: BluetoothRemoteGATTService,
  characteristic: string
): Promise<string | null> {
  try {
    const ch = await svc.getCharacteristic(characteristic);
    const txt = decodeText(await ch.readValue());
    return txt || null;
  } catch {
    return null;
  }
}

export function useScooterBluetooth(onRememberDevice?: (name: string) => void) {
  const isSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  const [status, setStatus] = useState<BluetoothStatus>('idle');
  const [deviceInfo, setDeviceInfo] = useState<ConnectedScooterInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gattNote, setGattNote] = useState<string | null>(null);
  const [knownDevices, setKnownDevices] = useState<KnownBluetoothDevice[]>([]);
  const [canReconnect, setCanReconnect] = useState(false);

  const deviceRef = useRef<BluetoothDevice | null>(null);
  const knownDeviceMapRef = useRef<Map<string, BluetoothDevice>>(new Map());
  const batteryCharRef = useRef<BluetoothRemoteGATTCharacteristic | null>(null);
  const rememberRef = useRef(onRememberDevice);

  useEffect(() => {
    rememberRef.current = onRememberDevice;
  });

  const handleBatteryNotify = useCallback((event: Event) => {
    const target = event.target as BluetoothRemoteGATTCharacteristic | null;
    const view = target?.value;
    if (!view || view.byteLength < 1) return;
    const nextPct = view.getUint8(0);
    setDeviceInfo((prev) => (prev ? {...prev, batteryPct: nextPct} : prev));
  }, []);

  const cleanupBatteryNotify = useCallback(() => {
    const ch = batteryCharRef.current;
    if (ch) {
      ch.removeEventListener('characteristicvaluechanged', handleBatteryNotify);
      try {
        void ch.stopNotifications().catch(() => {
          // Device may already be disconnected
        });
      } catch {
        // Ignore teardown failures
      }
      batteryCharRef.current = null;
    }
  }, [handleBatteryNotify]);

  const handleDisconnectEvent = useCallback(() => {
    cleanupBatteryNotify();
    setStatus('disconnected');
  }, [cleanupBatteryNotify]);

  const refreshKnownDevices = useCallback(async () => {
    if (!navigator.bluetooth?.getDevices) return;
    try {
      const devices = await navigator.bluetooth.getDevices();
      const map = new Map<string, BluetoothDevice>();
      const list: KnownBluetoothDevice[] = [];
      for (const dev of devices) {
        map.set(dev.id, dev);
        list.push({
          id: dev.id,
          name: dev.name?.trim() || 'Bluetooth Device',
        });
      }
      knownDeviceMapRef.current = map;
      setKnownDevices(list);
    } catch {
      // Browser may disallow getDevices without flag/permission
    }
  }, []);

  useEffect(() => {
    void refreshKnownDevices();
  }, [refreshKnownDevices]);

  useEffect(() => {
    return () => {
      cleanupBatteryNotify();
      const dev = deviceRef.current;
      if (dev) {
        dev.removeEventListener('gattserverdisconnected', handleDisconnectEvent);
        if (dev.gatt?.connected) {
          dev.gatt.disconnect();
        }
      }
    };
  }, [cleanupBatteryNotify, handleDisconnectEvent]);

  const connectToDevice = useCallback(
    async (device: BluetoothDevice) => {
      cleanupBatteryNotify();

      if (deviceRef.current && deviceRef.current !== device) {
        deviceRef.current.removeEventListener(
          'gattserverdisconnected',
          handleDisconnectEvent
        );
      }

      deviceRef.current = device;
      setCanReconnect(true);
      device.addEventListener('gattserverdisconnected', handleDisconnectEvent);

      const resolvedName = device.name?.trim() || 'Bluetooth Device';
      rememberRef.current?.(resolvedName);
      setStatus('connecting');
      setError(null);
      setGattNote(null);

      let batteryPct: number | null = null;
      let manufacturer: string | null = null;
      let modelNumber: string | null = null;
      let firmware: string | null = null;
      let hardwareRevision: string | null = null;
      let serialNumber: string | null = null;
      const services: string[] = [];

      if (!device.gatt) {
        setDeviceInfo({
          id: device.id,
          name: resolvedName,
          batteryPct: null,
          manufacturer: null,
          modelNumber: null,
          firmware: null,
          hardwareRevision: null,
          serialNumber: null,
          services: [],
          connectedAt: Date.now(),
        });
        setGattNote(
          'Device selected, but it does not expose a Web Bluetooth GATT server.'
        );
        setStatus('connected');
        return;
      }

      const server = await device.gatt.connect();

      // Discover all primary services permitted by optionalServices
      try {
        const primaryServices = await server.getPrimaryServices();
        for (const svc of primaryServices) {
          services.push(svc.uuid);
        }
      } catch {
        // Some motorcycle/scooter clusters restrict generic service enumeration
      }

      // Read standard Battery Service (0x180F / 0x2A19) and subscribe if notify is supported
      try {
        const battSvc = await server.getPrimaryService('battery_service');
        const battChar = await battSvc.getCharacteristic('battery_level');
        const battVal = await battChar.readValue();
        if (battVal.byteLength >= 1) {
          batteryPct = battVal.getUint8(0);
        }
        if (battChar.properties?.notify) {
          try {
            battChar.addEventListener(
              'characteristicvaluechanged',
              handleBatteryNotify
            );
            await battChar.startNotifications();
            batteryCharRef.current = battChar;
          } catch {
            battChar.removeEventListener(
              'characteristicvaluechanged',
              handleBatteryNotify
            );
          }
        }
      } catch {
        batteryPct = null;
      }

      // Read standard Device Information Service (0x180A) if exposed
      try {
        const infoSvc = await server.getPrimaryService('device_information');
        [manufacturer, modelNumber, firmware, hardwareRevision, serialNumber] =
          await Promise.all([
            readOptionalString(infoSvc, 'manufacturer_name_string'),
            readOptionalString(infoSvc, 'model_number_string'),
            readOptionalString(infoSvc, 'firmware_revision_string'),
            readOptionalString(infoSvc, 'hardware_revision_string'),
            readOptionalString(infoSvc, 'serial_number_string'),
          ]);
      } catch {
        // Optional service
      }

      setDeviceInfo({
        id: device.id,
        name: resolvedName,
        batteryPct,
        manufacturer,
        modelNumber,
        firmware,
        hardwareRevision,
        serialNumber,
        services,
        connectedAt: Date.now(),
      });

      if (services.length === 0 && batteryPct === null && !manufacturer) {
        setGattNote(
          'Connected over BLE, but this vehicle did not expose standard Battery or Device Information services. Proprietary cluster features (turn-by-turn dash arrows, call alerts) still require the manufacturer’s official app.'
        );
      }

      setStatus('connected');
      void refreshKnownDevices();
    },
    [
      cleanupBatteryNotify,
      handleBatteryNotify,
      handleDisconnectEvent,
      refreshKnownDevices,
    ]
  );

  const mapConnectError = useCallback((err: unknown) => {
    const name = err instanceof DOMException ? err.name : (err as Error)?.name;
    const message =
      err instanceof Error ? err.message : 'Unable to connect via Bluetooth.';

    if (name === 'NotFoundError' && /cancelled|canceled/i.test(message)) {
      setStatus(deviceRef.current?.gatt?.connected ? 'connected' : 'idle');
      return;
    }

    if (name === 'SecurityError') {
      setStatus('error');
      setError(
        'Bluetooth access is blocked in this embedded preview frame. Open the app directly in Chrome or Edge to pair a motorcycle or scooter.'
      );
      return;
    }

    if (name === 'NetworkError') {
      setStatus('error');
      setError(
        'Could not reach the Bluetooth device. Make sure ignition is ON, stay within range, and confirm it is not already connected to another app.'
      );
      return;
    }

    setStatus('error');
    setError(message);
  }, []);

  const connect = useCallback(
    async (namePrefix?: string) => {
      if (!navigator.bluetooth) {
        setStatus('error');
        setError(
          'Web Bluetooth is not supported in this browser. Open this app in Chrome or Edge on Android or desktop.'
        );
        return;
      }

      setError(null);
      setGattNote(null);
      setStatus('scanning');

      try {
        const trimmedPrefix = namePrefix?.trim();
        const device = await navigator.bluetooth.requestDevice(
          trimmedPrefix
            ? {
                filters: [{namePrefix: trimmedPrefix}],
                optionalServices: OPTIONAL_SERVICES,
              }
            : {
                acceptAllDevices: true,
                optionalServices: OPTIONAL_SERVICES,
              }
        );

        await connectToDevice(device);
      } catch (err: unknown) {
        mapConnectError(err);
      }
    },
    [connectToDevice, mapConnectError]
  );

  const connectKnownDevice = useCallback(
    async (deviceId: string) => {
      const target = knownDeviceMapRef.current.get(deviceId);
      if (!target) {
        setError('Previously paired device is no longer cached. Use Connect Vehicle.');
        return;
      }
      try {
        await connectToDevice(target);
      } catch (err: unknown) {
        mapConnectError(err);
      }
    },
    [connectToDevice, mapConnectError]
  );

  const reconnect = useCallback(async () => {
    const dev = deviceRef.current;
    if (!dev) return;
    try {
      await connectToDevice(dev);
    } catch (err: unknown) {
      mapConnectError(err);
    }
  }, [connectToDevice, mapConnectError]);

  const disconnect = useCallback(() => {
    cleanupBatteryNotify();
    const dev = deviceRef.current;
    if (dev?.gatt?.connected) {
      dev.gatt.disconnect();
    }
    setStatus('disconnected');
  }, [cleanupBatteryNotify]);

  return {
    isSupported,
    status,
    deviceInfo,
    knownDevices,
    canReconnect,
    error,
    gattNote,
    connect,
    connectKnownDevice,
    reconnect,
    disconnect,
  };
}
