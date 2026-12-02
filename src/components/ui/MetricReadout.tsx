interface MetricReadoutProps {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
}

export function MetricReadout({label, value, unit, hint}: MetricReadoutProps) {
  return (
    <div className="flex flex-col gap-1 py-0.5">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-2xl font-bold tracking-tight text-[#0F1E36] tabular-nums">
          {value}
        </span>
        {unit ? <span className="text-xs font-mono text-blue-600 font-medium">{unit}</span> : null}
      </div>
      {hint ? <span className="text-xs text-slate-500 leading-snug">{hint}</span> : null}
    </div>
  );
}
