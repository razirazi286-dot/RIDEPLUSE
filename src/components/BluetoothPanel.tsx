import {useState} from 'react';
import {
  BatteryCharging,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Check,
  Info,
  RefreshCw,
} from 'lucide-react';
import {
  BluetoothStatus,
  ConnectedScooterInfo,
  KnownBluetoothDevice,
  formatServiceUuid,
} from '../hooks/useScooterBluetooth';

export interface VehiclePreset {
  id: string;
  group: 'Suzuki' | 'Other';
  name: string;
  tankCapacityL: number;
  baselineKmPerL: number;
}

const VEHICLE_PRESETS: VehiclePreset[] = [
  {id: 'suzuki-access-125', group: 'Suzuki', name: 'Suzuki Access 125', tankCapacityL: 5.0, baselineKmPerL: 45},
  {id: 'suzuki-burgman-125', group: 'Suzuki', name: 'Suzuki Burgman Street 125', tankCapacityL: 5.5, baselineKmPerL: 44},
  {id: 'suzuki-avenis-125', group: 'Suzuki', name: 'Suzuki Avenis 125', tankCapacityL: 5.2, baselineKmPerL: 43},
  {id: 'suzuki-gixxer-155', group: 'Suzuki', name: 'Suzuki Gixxer 155', tankCapacityL: 12.0, baselineKmPerL: 45},
  {id: 'suzuki-gixxer-sf-250', group: 'Suzuki', name: 'Suzuki Gixxer SF 250', tankCapacityL: 12.0, baselineKmPerL: 36},
  {id: 'suzuki-vstrom-250', group: 'Suzuki', name: 'Suzuki V-Strom SX 250', tankCapacityL: 12.0, baselineKmPerL: 35},
  {id: 'other-scooter-125', group: 'Other', name: '125cc Commuter Scooter', tankCapacityL: 5.3, baselineKmPerL: 44},
  {id: 'other-street-150', group: 'Other', name: '150cc Street Bike', tankCapacityL: 12.0, baselineKmPerL: 42},
  {id: 'other-cruiser-350', group: 'Other', name: '350cc Cruiser', tankCapacityL: 13.0, baselineKmPerL: 34},
  {id: 'other-tourer-500', group: 'Other', name: '500cc+ Tourer / ADV', tankCapacityL: 17.5, baselineKmPerL: 24},
];

const QUICK_FILTERS: Array<{label: string; prefix: string}> = [
  {label: 'All Devices', prefix: ''},
  {label: 'Suzuki', prefix: 'Suzuki'},
  {label: 'Access', prefix: 'Access'},
  {label: 'Burgman', prefix: 'Burgman'},
  {label: 'Avenis', prefix: 'Avenis'},
  {label: 'Gixxer', prefix: 'Gixxer'},
  {label: 'Honda', prefix: 'Honda'},
  {label: 'Yamaha', prefix: 'Yamaha'},
  {label: 'TVS', prefix: 'TVS'},
  {label: 'OBD', prefix: 'OBD'},
];

interface BluetoothPanelProps {
  isSupported: boolean;
  status: BluetoothStatus;
  deviceInfo: ConnectedScooterInfo | null;
  knownDevices: KnownBluetoothDevice[];
  canReconnect: boolean;
  lastDeviceName: string | null;
  error: string | null;
  gattNote: string | null;
  bikeName: string;
  onConnect: (namePrefix?: string) => void;
  onConnectKnownDevice: (deviceId: string) => void;
  onReconnect: () => void;
  onDisconnect: () => void;
  onApplyVehiclePreset: (preset: {
    name: string;
    tankCapacityL: number;
    baselineKmPerL: number;
  }) => void;
}

export function BluetoothPanel({
  isSupported,
  status,
  deviceInfo,
  knownDevices,
  canReconnect,
  lastDeviceName,
  error,
  gattNote,
  bikeName,
  onConnect,
  onConnectKnownDevice,
  onReconnect,
  onDisconnect,
  onApplyVehiclePreset,
}: BluetoothPanelProps) {
  const [nameFilter, setNameFilter] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState(
    () =>
      VEHICLE_PRESETS.find((p) =>
        p.name.toLowerCase().includes(bikeName.toLowerCase())
      )?.id ?? VEHICLE_PRESETS[0].id
  );
  const [presetApplied, setPresetApplied] = useState(false);

  const isConnected = status === 'connected' && deviceInfo !== null;
  const isBusy = status === 'scanning' || status === 'connecting';

  const handleApplyPreset = () => {
    const preset = VEHICLE_PRESETS.find((p) => p.id === selectedPresetId);
    if (!preset) return;
    onApplyVehiclePreset({
      name: preset.name,
      tankCapacityL: preset.tankCapacityL,
      baselineKmPerL: preset.baselineKmPerL,
    });
    setPresetApplied(true);
    window.setTimeout(() => setPresetApplied(false), 2000);
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        {/* Left: Universal Vehicle Bluetooth Controls */}
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isConnected
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                    : 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                }`}
              >
                {isConnected ? (
                  <BluetoothConnected className="w-5 h-5" aria-hidden="true" />
                ) : !isSupported ? (
                  <BluetoothOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Bluetooth className="w-5 h-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Motorcycle &amp; Scooter Bluetooth
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {isConnected
                    ? `Connected to ${deviceInfo.name}`
                    : status === 'scanning'
                      ? 'Select your motorcycle, scooter, or OBD adapter in browser prompt…'
                      : status === 'connecting'
                        ? 'Connecting to Bluetooth GATT server…'
                        : !isSupported
                          ? 'Requires Chrome or Edge with Web Bluetooth support'
                          : lastDeviceName
                            ? `Disconnected · Last paired: ${lastDeviceName}`
                            : 'Connect any Suzuki or other BLE bike, scooter, OBD-II reader, or accessory'}
                </p>
              </div>
            </div>
          </div>

          {/* Vehicle Filter & Connect Actions */}
          {!isConnected ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!isSupported || isBusy}
                  onClick={() => onConnect(nameFilter || undefined)}
                  className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Bluetooth className="w-4 h-4" aria-hidden="true" />
                  {isBusy ? 'Connecting…' : 'Connect Vehicle'}
                </button>

                {canReconnect && (
                  <button
                    type="button"
                    disabled={!isSupported || isBusy}
                    onClick={onReconnect}
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reconnect
                  </button>
                )}

                <input
                  type="text"
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  placeholder="Optional name filter (e.g. Suzuki, Royal, OBD)"
                  aria-label="Bluetooth device name prefix filter"
                  className="flex-1 min-w-[210px] h-11 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 transition-colors"
                />
              </div>

              {/* Quick brand/model filter selector */}
              <div
                role="group"
                aria-label="Quick Bluetooth brand filters"
                className="flex flex-wrap gap-1.5"
              >
                {QUICK_FILTERS.map((f) => {
                  const active = nameFilter.trim().toLowerCase() === f.prefix.toLowerCase();
                  return (
                    <button
                      key={f.label}
                      type="button"
                      onClick={() => setNameFilter(f.prefix)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                          : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Previously authorized devices in Chromium */}
              {knownDevices.length > 0 && (
                <div className="pt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Saved:</span>
                  {knownDevices.map((dev) => (
                    <button
                      key={dev.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConnectKnownDevice(dev.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Bluetooth className="w-3 h-3 text-blue-500" aria-hidden="true" />
                      {dev.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onDisconnect}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BluetoothOff className="w-3.5 h-3.5" aria-hidden="true" />
                Disconnect
              </button>
              <button
                type="button"
                disabled={!isSupported || isBusy}
                onClick={() => onConnect(nameFilter || undefined)}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Switch Device
              </button>
            </div>
          )}

          {error && (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          {gattNote && (
            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 rounded-lg px-3.5 py-2.5">
              {gattNote}
            </p>
          )}

          {/* Real GATT Readings when Connected */}
          {isConnected && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Device</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                  {deviceInfo.name}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5" aria-hidden="true" />
                  BLE Battery
                </div>
                <div className="font-mono-num font-medium text-slate-900 dark:text-white mt-0.5">
                  {deviceInfo.batteryPct !== null ? `${deviceInfo.batteryPct}%` : 'Not exposed'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Manufacturer</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                  {deviceInfo.manufacturer || 'Not exposed'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">GATT Services</div>
                <div className="font-mono-num font-medium text-slate-900 dark:text-white mt-0.5">
                  {deviceInfo.services.length}
                </div>
              </div>

              {(deviceInfo.modelNumber ||
                deviceInfo.firmware ||
                deviceInfo.hardwareRevision) && (
                <div className="col-span-2 sm:col-span-4 grid grid-cols-2 sm:grid-cols-3 gap-4 pt-1">
                  {deviceInfo.modelNumber && (
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Model</div>
                      <div className="font-mono-num text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                        {deviceInfo.modelNumber}
                      </div>
                    </div>
                  )}
                  {deviceInfo.firmware && (
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Firmware</div>
                      <div className="font-mono-num text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                        {deviceInfo.firmware}
                      </div>
                    </div>
                  )}
                  {deviceInfo.hardwareRevision && (
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Hardware</div>
                      <div className="font-mono-num text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                        {deviceInfo.hardwareRevision}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {deviceInfo.services.length > 0 && (
                <div className="col-span-2 sm:col-span-4 pt-2">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Discovered services
                  </div>
                  <div className="text-xs font-mono-num text-slate-700 dark:text-slate-300 break-words">
                    {deviceInfo.services.map(formatServiceUuid).join(' · ')}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Vehicle Spec Preset Picker */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="vehicle-preset-select"
              className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Bike / Scooter specs
            </label>
            <select
              id="vehicle-preset-select"
              value={selectedPresetId}
              onChange={(e) => setSelectedPresetId(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white cursor-pointer"
            >
              <optgroup label="Suzuki">
                {VEHICLE_PRESETS.filter((p) => p.group === 'Suzuki').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.tankCapacityL}L · {p.baselineKmPerL} km/L)
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other Motorcycles & Scooters">
                {VEHICLE_PRESETS.filter((p) => p.group === 'Other').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.tankCapacityL}L · {p.baselineKmPerL} km/L)
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={handleApplyPreset}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {presetApplied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  Applied
                </>
              ) : (
                'Apply Specs'
              )}
            </button>
          </div>
        </div>

        {/* Right: Quick Pairing Steps & Compatibility Note */}
        <div className="lg:w-80 lg:border-l lg:border-slate-200 dark:lg:border-slate-800 lg:pl-6 space-y-3 shrink-0">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Pairing checklist
          </h3>
          <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 list-decimal list-inside">
            <li>Turn ignition ON (parked, engine off while pairing).</li>
            <li>Enable Bluetooth pairing on the dash or plug in a BLE OBD-II adapter.</li>
            <li>Use All Devices (or pick a brand filter) and tap Connect Vehicle.</li>
          </ol>
          <p className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Web Bluetooth connects to BLE bikes, scooters, and OBD/serial accessories and reads standard exposed data (battery, device info, services). Classic Bluetooth audio and proprietary dash arrows (Suzuki Ride Connect, RoadSync, Y-Connect) require each brand&apos;s native app.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
