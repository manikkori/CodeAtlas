import { getNodesBounds, getViewportForBounds } from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';

export function slugifyFilename(name, fallback = 'codeatlas') {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/**
 * Triggers a client-side file download from either raw text or a data URL.
 */
export function triggerDownload(hrefOrText, filename, mimeType = 'text/plain;charset=utf-8') {
  let href = hrefOrText;
  let revoke = false;

  if (!String(hrefOrText).startsWith('data:')) {
    const blob = new Blob([hrefOrText], { type: mimeType });
    href = URL.createObjectURL(blob);
    revoke = true;
  }

  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (revoke) {
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
}

function shouldFilterExportNode(domNode) {
  if (!(domNode instanceof HTMLElement)) return true;
  const cls = domNode.className;
  if (typeof cls === 'string') {
    if (
      cls.includes('react-flow__controls') ||
      cls.includes('react-flow__minimap') ||
      cls.includes('react-flow__attribution')
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Exports a React Flow canvas (either active viewport or computed full bounds) to PNG or SVG via html-to-image.
 */
export async function exportReactFlowAsImage({
  containerEl,
  rfInstance,
  format = 'png',
  filenameBase = 'codeatlas-map',
}) {
  const rootEl =
    containerEl ||
    document.querySelector('.react-flow');

  if (!rootEl) {
    throw new Error('Open a graph view (Architecture, Data model, API map, or Health) before exporting an image.');
  }

  const viewportEl = rootEl.querySelector('.react-flow__viewport');
  const nodes = rfInstance?.getNodes?.() || [];
  const exporter = format === 'svg' ? toSvg : toPng;

  let targetEl = rootEl;
  let options = {
    backgroundColor: '#090A0F',
    pixelRatio: format === 'png' ? 2 : 1,
    filter: shouldFilterExportNode,
  };

  if (viewportEl && nodes.length > 0) {
    const bounds = getNodesBounds(nodes);
    const pad = 64;
    const width = Math.max(960, Math.min(2600, Math.ceil(bounds.width + pad * 2)));
    const height = Math.max(600, Math.min(2000, Math.ceil(bounds.height + pad * 2)));
    const transform = getViewportForBounds(bounds, width, height, 0.25, 1.5, 0.08);

    targetEl = viewportEl;
    options = {
      backgroundColor: '#090A0F',
      width,
      height,
      pixelRatio: format === 'png' ? 2 : 1,
      style: {
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.zoom})`,
      },
    };
  }

  let dataUrl;
  try {
    dataUrl = await exporter(targetEl, options);
  } catch {
    // Fallback with skipFonts if an external stylesheet blocks CSSOM rule reading
    dataUrl = await exporter(targetEl, { ...options, skipFonts: true });
  }

  triggerDownload(dataUrl, `${slugifyFilename(filenameBase)}.${format}`);
}
