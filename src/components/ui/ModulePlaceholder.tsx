import type {ReactNode} from 'react';
import type {ModuleDescriptor} from '../../../shared/types.ts';
import {Panel} from './Panel.tsx';
import {SectionHeader} from './SectionHeader.tsx';
import {StatusIndicator} from './StatusIndicator.tsx';

interface ModulePlaceholderProps {
  module: ModuleDescriptor;
  previewSlot?: ReactNode;
}

export function ModulePlaceholder({module, previewSlot}: ModulePlaceholderProps) {
  return (
    <Panel className="space-y-6">
      <SectionHeader
        index={module.index}
        title={module.title}
        description={module.summary}
        action={<StatusIndicator tone="info" label="Stage 1 Architecture Ready" />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-2.5">
          <h3 className="text-xs font-medium text-slate-500">Core Responsibilities</h3>
          <ul className="space-y-2 text-sm text-slate-700 list-disc pl-4 marker:text-blue-600">
            {module.responsibilities.map((item) => (
              <li key={item} className="leading-relaxed">
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-medium text-slate-500">Inputs and Controls</h3>
          <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-4 marker:text-slate-400">
            {module.plannedInputs.map((input) => (
              <li key={input} className="leading-relaxed">
                {input}
              </li>
            ))}
          </ul>
          <div className="pt-2">
            <h4 className="text-xs font-medium text-slate-500">Backend Contract</h4>
            <p className="mt-1 font-mono text-xs text-blue-700">{module.backendEndpoint}</p>
          </div>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-medium text-slate-500">Expected Outputs</h3>
          <ul className="space-y-1.5 text-sm text-slate-600 list-disc pl-4 marker:text-slate-400">
            {module.plannedOutputs.map((output) => (
              <li key={output} className="leading-relaxed">
                {output}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {previewSlot ? (
        <div className="pt-5 border-t border-slate-200">{previewSlot}</div>
      ) : null}
    </Panel>
  );
}
