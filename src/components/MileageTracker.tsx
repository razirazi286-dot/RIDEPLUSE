import React, {useEffect, useState} from 'react';
import {Check, Download, Fuel, Plus, Trash2} from 'lucide-react';
import {BikeProfile, FuelLog, Units} from '../types/ride';
import {
  convertDistanceValue,
  distanceUnitLabel,
  downloadCsv,
  economyUnitLabel,
  economyValue,
  formatDistance,
  formatEconomy,
  formatFuelVolume,
} from '../utils/coordinates';

interface MileageTrackerProps {
  bike: BikeProfile;
  fuelLogs: FuelLog[];
  measuredEconomy: number | null;
  activeKmPerL: number;
  fuelRemainingL: number;
  estimatedRangeKm: number;
  units: Units;
  onAddFuelLog: (entry: Omit<FuelLog, 'id' | 'calculatedKmPerL' | 'segmentKm'>) => void;
  onDeleteFuelLog: (id: string) => void;
  onUpdateBike: (patch: Partial<BikeProfile>) => void;
  onMarkServiceDone: (serviceId: string) => void;
}

export function MileageTracker({
  bike,
  fuelLogs,
  measuredEconomy,
  activeKmPerL,
  fuelRemainingL,
  estimatedRangeKm,
  units,
  onAddFuelLog,
  onDeleteFuelLog,
  onUpdateBike,
  onMarkServiceDone,
}: MileageTrackerProps) {
  const [odoInput, setOdoInput] = useState(
    convertDistanceValue(bike.odometerKm, units).toFixed(1)
  );
  const [volumeInput, setVolumeInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [fullTank, setFullTank] = useState(true);
  const [note, setNote] = useState('');
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // Bike settings editor state
  const [bikeName, setBikeName] = useState(bike.name);
  const [bikeOdo, setBikeOdo] = useState(String(bike.odometerKm));
  const [tankL, setTankL] = useState(String(bike.tankCapacityL));
  const [baselineKmPL, setBaselineKmPL] = useState(String(bike.baselineKmPerL));
  const [fuelPct, setFuelPct] = useState(String(bike.currentFuelPct));
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setOdoInput(convertDistanceValue(bike.odometerKm, units).toFixed(1));
  }, [bike.odometerKm, units]);

  useEffect(() => {
    setBikeName(bike.name);
    setBikeOdo(String(bike.odometerKm));
    setTankL(String(bike.tankCapacityL));
    setBaselineKmPL(String(bike.baselineKmPerL));
    setFuelPct(String(bike.currentFuelPct));
  }, [
    bike.name,
    bike.odometerKm,
    bike.tankCapacityL,
    bike.baselineKmPerL,
    bike.currentFuelPct,
  ]);

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const odoVal = Number(odoInput);
    const volVal = Number(volumeInput);
    const costVal = Number(costInput || 0);

    if (!Number.isFinite(odoVal) || odoVal <= 0 || !Number.isFinite(volVal) || volVal <= 0) {
      setFormMsg('Enter valid positive odometer and fuel quantity values.');
      return;
    }

    const odometerKm = units === 'imperial' ? odoVal / 0.621371 : odoVal;
    const liters = units === 'imperial' ? volVal / 0.264172 : volVal;

    onAddFuelLog({
      date: Date.now(),
      odometerKm: Number(odometerKm.toFixed(1)),
      liters: Number(liters.toFixed(2)),
      totalCost: Math.max(0, Number(costVal.toFixed(2))),
      fullTank,
      note: note.trim() || undefined,
    });

    setOdoInput(convertDistanceValue(Math.max(bike.odometerKm, odometerKm), units).toFixed(1));
    setVolumeInput('');
    setCostInput('');
    setNote('');
    setFormMsg('Fill-up recorded. Running mileage recalculated.');
    window.setTimeout(() => setFormMsg(null), 3000);
  };

  const handleSaveBikeSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const nextOdo = Number(bikeOdo);
    const nextTank = Number(tankL);
    const nextBase = Number(baselineKmPL);
    const nextPct = Number(fuelPct);

    onUpdateBike({
      name: bikeName.trim() || bike.name,
      odometerKm: Number.isFinite(nextOdo) && nextOdo >= 0 ? Number(nextOdo.toFixed(1)) : bike.odometerKm,
      tankCapacityL: Number.isFinite(nextTank) && nextTank > 0 ? nextTank : bike.tankCapacityL,
      baselineKmPerL: Number.isFinite(nextBase) && nextBase > 0 ? nextBase : bike.baselineKmPerL,
      currentFuelPct:
        Number.isFinite(nextPct) ? Math.max(0, Math.min(100, Math.round(nextPct))) : bike.currentFuelPct,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleExportCsv = () => {
    const rows: string[][] = [
      ['Date', 'Odometer (km)', 'Volume (L)', 'Total Cost', 'Full Tank', 'Segment (km)', 'Mileage (km/L)', 'Note'],
      ...fuelLogs.map((l) => [
        new Date(l.date).toISOString().slice(0, 10),
        l.odometerKm.toFixed(1),
        l.liters.toFixed(2),
        l.totalCost.toFixed(2),
        l.fullTank ? 'Yes' : 'No',
        l.segmentKm?.toFixed(1) ?? '',
        l.calculatedKmPerL?.toFixed(2) ?? '',
        l.note ?? '',
      ]),
    ];
    downloadCsv('ridepulse-fuel-log.csv', rows);
  };

  // Build trend points from valid full-to-full logs (oldest -> newest)
  const chartPoints = [...fuelLogs]
    .reverse()
    .filter((l) => typeof l.calculatedKmPerL === 'number' && l.calculatedKmPerL > 0)
    .map((l) => ({
      id: l.id,
      label: new Date(l.date).toLocaleDateString(undefined, {month: 'short', day: 'numeric'}),
      value: economyValue(l.calculatedKmPerL ?? 0, units),
    }));

  const totalSpent = fuelLogs.reduce((sum, l) => sum + l.totalCost, 0);
  const totalLiters = fuelLogs.reduce((sum, l) => sum + l.liters, 0);
  const totalMeasuredKm = fuelLogs.reduce((sum, l) => sum + (l.segmentKm ?? 0), 0);
  const costPerKm = totalMeasuredKm > 0 && totalSpent > 0 ? totalSpent / totalMeasuredKm : null;

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Running Mileage & Fuel
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Log full-tank fill-ups to track real-world {economyUnitLabel(units)}, tank range, and riding cost.
          </p>
        </div>

        {fuelLogs.length > 0 && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        )}
      </div>

      {/* Top Metric Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {measuredEconomy !== null ? 'Measured average' : 'Baseline mileage'}
          </div>
          <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatEconomy(activeKmPerL, units)}
          </div>
        </div>
        <div className="p-5 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">Est. range remaining</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatDistance(estimatedRangeKm, units, 0)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
            {formatFuelVolume(fuelRemainingL, units)} in tank
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total fuel logged</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-white mt-1">
            {formatFuelVolume(totalLiters, units)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
            {fuelLogs.length} fill-up{fuelLogs.length === 1 ? '' : 's'}
          </div>
        </div>
        <div className="p-5 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">Fuel spend</div>
          <div className="text-2xl font-semibold font-mono-num text-slate-900 dark:text-white mt-1">
            {bike.currencySymbol}
            {totalSpent.toFixed(2)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
            {costPerKm !== null
              ? `${bike.currencySymbol}${(units === 'imperial' ? costPerKm / 0.621371 : costPerKm).toFixed(2)} / ${distanceUnitLabel(units)}`
              : 'Log 2 full tanks for cost/dist'}
          </div>
        </div>
      </section>

      {/* Main Split: Fuel Logger + Trend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleLogSubmit}
          className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Fuel className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Log Fuel Fill-Up
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fuel-odo" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Odometer ({distanceUnitLabel(units)})
              </label>
              <input
                id="fuel-odo"
                type="number"
                step="0.1"
                value={odoInput}
                onChange={(e) => setOdoInput(e.target.value)}
                required
                className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fuel-volume" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Quantity ({units === 'imperial' ? 'gal' : 'L'})
              </label>
              <input
                id="fuel-volume"
                type="number"
                step="0.01"
                value={volumeInput}
                onChange={(e) => setVolumeInput(e.target.value)}
                placeholder={units === 'imperial' ? '2.50' : '9.50'}
                required
                className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="fuel-cost" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Total cost ({bike.currencySymbol})
              </label>
              <input
                id="fuel-cost"
                type="number"
                step="0.01"
                value={costInput}
                onChange={(e) => setCostInput(e.target.value)}
                placeholder="12.00"
                className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fuel-note" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Note (optional)
              </label>
              <input
                id="fuel-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Highway ride"
                className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fullTank}
              onChange={(e) => setFullTank(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 accent-blue-600"
            />
            Filled to full tank (required for exact running mileage calculation)
          </label>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 w-full h-11 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Save Fill-Up
          </button>

          {formMsg && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">{formMsg}</p>
          )}
        </form>

        {/* Mileage Trend SVG Chart + History Table */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
              Economy Trend ({economyUnitLabel(units)})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Calculated automatically between consecutive full-tank fill-ups.
            </p>

            {chartPoints.length < 2 ? (
              <div className="h-44 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-center px-6">
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Log at least two full-tank fill-ups at increasing odometer readings to plot your running mileage trend line.
                </p>
              </div>
            ) : (
              <MileageLineChart points={chartPoints} unit={economyUnitLabel(units)} />
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Fill-Up History
              </h2>
              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                {fuelLogs.length} entries
              </span>
            </div>

            {fuelLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No fuel entries logged yet. Add your current odometer and fill-up above to start measuring real-world running mileage.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="text-left font-medium px-5 py-3">Date</th>
                      <th className="text-right font-medium px-4 py-3">Odometer</th>
                      <th className="text-right font-medium px-4 py-3">Fuel</th>
                      <th className="text-right font-medium px-4 py-3">Mileage</th>
                      <th className="text-right font-medium px-5 py-3">Cost</th>
                      <th className="w-10 px-2 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {fuelLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 text-slate-900 dark:text-white whitespace-nowrap">
                          {new Date(log.date).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                          {log.note && (
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                              {log.note}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatDistance(log.odometerKm, units, 1)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatFuelVolume(log.liters, units)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-900 dark:text-white font-medium whitespace-nowrap">
                          {log.calculatedKmPerL
                            ? formatEconomy(log.calculatedKmPerL, units)
                            : log.fullTank
                              ? 'Baseline'
                              : 'Partial'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono-num text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {bike.currencySymbol}
                          {log.totalCost.toFixed(2)}
                        </td>
                        <td className="px-2 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteFuelLog(log.id)}
                            aria-label="Delete fuel log"
                            className="p-1.5 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bike Profile & Odometer Calibration */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121822] p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          Bike Profile & Baseline Calibration
        </h2>
        <form
          onSubmit={handleSaveBikeSettings}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
        >
          <div className="lg:col-span-2">
            <label htmlFor="bike-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Bike name
            </label>
            <input
              id="bike-name"
              type="text"
              value={bikeName}
              onChange={(e) => setBikeName(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="bike-odo" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Odometer (km)
            </label>
            <input
              id="bike-odo"
              type="number"
              step="0.1"
              value={bikeOdo}
              onChange={(e) => setBikeOdo(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="bike-tank" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Tank (L)
            </label>
            <input
              id="bike-tank"
              type="number"
              step="0.5"
              value={tankL}
              onChange={(e) => setTankL(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="bike-base-kmpl" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Est. km/L
            </label>
            <input
              id="bike-base-kmpl"
              type="number"
              step="0.5"
              value={baselineKmPL}
              onChange={(e) => setBaselineKmPL(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="bike-fuel-pct" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Fuel (%)
            </label>
            <input
              id="bike-fuel-pct"
              type="number"
              min="0"
              max="100"
              value={fuelPct}
              onChange={(e) => setFuelPct(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-sm font-mono-num text-slate-900 dark:text-white"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-6 flex items-center justify-between pt-2">
            <div className="flex flex-wrap gap-3">
              {bike.services.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onMarkServiceDone(s.id)}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                  Reset {s.name}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              {savedNotice ? 'Saved' : 'Update Profile'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function MileageLineChart({
  points,
  unit,
}: {
  points: {id: string; label: string; value: number}[];
  unit: string;
}) {
  const width = 620;
  const height = 190;
  const padX = 42;
  const padY = 22;

  const vals = points.map((p) => p.value);
  const minVal = Math.floor(Math.min(...vals) * 0.9);
  const maxVal = Math.ceil(Math.max(...vals) * 1.1) || minVal + 1;
  const span = Math.max(1, maxVal - minVal);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (p.value - minVal) / span) * (height - padY * 2);
    return {x, y, ...p};
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-48 block"
        role="img"
        aria-label={`Running mileage trend in ${unit}`}
      >
        <defs>
          <linearGradient id="mileageFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((t) => {
          const y = padY + t * (height - padY * 2);
          const v = maxVal - t * span;
          return (
            <g key={t}>
              <line
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeDasharray="3 4"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
                style={{fontFamily: 'var(--font-mono)'}}
              >
                {v.toFixed(0)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#mileageFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#3B82F6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((c) => (
          <g key={c.id}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="#3B82F6" className="stroke-white dark:stroke-[#121822]" strokeWidth="2" />
            <text
              x={c.x}
              y={c.y - 10}
              textAnchor="middle"
              className="fill-slate-700 dark:fill-slate-200 text-[10px] font-medium"
              style={{fontFamily: 'var(--font-mono)'}}
            >
              {c.value.toFixed(1)}
            </text>
            <text
              x={c.x}
              y={height - 4}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
