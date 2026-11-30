import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { exportReactFlowAsImage } from '../lib/exportUtils';

/**
 * Compact PNG / SVG map export triggers powered by html-to-image.
 */
export default function MapExportButtons({
  getContainer,
  rfInstance,
  filenameBase = 'codeatlas-map',
}) {
  const [exportingFormat, setExportingFormat] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleExport(format) {
    setExportingFormat(format);
    setErrorMsg('');
    try {
      await exportReactFlowAsImage({
        containerEl: getContainer?.(),
        rfInstance,
        format,
        filenameBase: `${filenameBase}-${format === 'svg' ? 'vector' : 'diagram'}`,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to export diagram image.');
    } finally {
      setExportingFormat('');
    }
  }

  return (
    <div className="relative flex items-center gap-1.5">
      <button
        type="button"
        disabled={Boolean(exportingFormat)}
        onClick={() => handleExport('png')}
        title="Download PNG image of map"
        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white disabled:opacity-50"
      >
        {exportingFormat === 'png' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#67E8F9]" />
        ) : (
          <Download className="h-3.5 w-3.5 text-[#67E8F9]" />
        )}
        PNG
      </button>

      <button
        type="button"
        disabled={Boolean(exportingFormat)}
        onClick={() => handleExport('svg')}
        title="Download SVG vector image of map"
        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#34D399]/50 hover:text-white disabled:opacity-50"
      >
        {exportingFormat === 'svg' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#34D399]" />
        ) : (
          <Download className="h-3.5 w-3.5 text-[#34D399]" />
        )}
        SVG
      </button>

      {errorMsg && (
        <span
          role="status"
          className="absolute top-full right-0 z-30 mt-1.5 w-56 rounded-lg border border-red-500/40 bg-[#140E13] px-2.5 py-1.5 text-[11px] text-red-200 shadow-xl"
        >
          {errorMsg}
        </span>
      )}
    </div>
  );
}
