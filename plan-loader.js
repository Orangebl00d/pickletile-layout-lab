// Layout Lab plan reader. All document bytes stay in the current browser.
// Vendored PDF.js 6.5.438 (legacy browser build), Apache 2.0, see vendor/LICENSE.
(() => {
  'use strict';
  const base = document.currentScript?.src || document.baseURI;
  const asset = path => new URL('vendor/' + path, base).href;
  const maxSide = 4000;
  const decode = bytes => Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
  const moduleURL = data => URL.createObjectURL(new Blob([decode(data)], {type:'text/javascript'}));
  let pdfLib;

  // Only these static decoders can be requested by a PDF worker. No document
  // URL, external script, file name or customer metadata enters a request.
  class LocalPDFAssets {
    async fetch({kind, filename}) {
      if (kind !== 'wasmUrl' || !['jbig2.wasm', 'openjpeg.wasm'].includes(filename)) {
        throw new Error('This PDF resource is unavailable.');
      }
      if (window.embeddedPDF) return decode(window.embeddedPDF.wasm?.[filename]);
      const response = await fetch(asset('wasm/' + filename), {mode:'same-origin'});
      if (!response.ok) throw new Error('Image decoder unavailable.');
      return new Uint8Array(await response.arrayBuffer());
    }
  }

  async function pdfLibrary() {
    const embedded = window.embeddedPDF;
    const lib = embedded ? moduleURL(embedded.lib) : asset('pdf.min.mjs');
    try {
      const pdf = await import(lib);
      // Keep the worker URL valid across all documents opened in this tab.
      pdf.GlobalWorkerOptions.workerSrc = embedded ? moduleURL(embedded.worker) : asset('pdf.worker.min.mjs');
      return pdf;
    } finally {
      if (embedded) URL.revokeObjectURL(lib);
    }
  }

  function checkPage(n, total, closed) {
    if (closed) throw new Error('Reopen the plan to view this sheet.');
    if (!Number.isInteger(n) || n < 1 || n > total) throw new Error('Choose a page from 1 to ' + total + '.');
  }

  async function raster(width, height, paint, type = 'image/png') {
    const canvas = document.createElement('canvas');
    try {
      canvas.width = Math.max(1, Math.min(maxSide, Math.round(width)));
      canvas.height = Math.max(1, Math.min(maxSide, Math.round(height)));
      const ctx = canvas.getContext('2d', {alpha:false});
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await paint(ctx, canvas.width, canvas.height);
      const url = canvas.toDataURL(type, 0.95);
      if (!url.startsWith('data:image/')) throw new Error('Empty rendering.');
      return {url, width:canvas.width, height:canvas.height};
    } finally {
      canvas.width = canvas.height = 0;
    }
  }

  async function openPDF(file) {
    let pdf;
    try {
      pdf = await (pdfLib ??= pdfLibrary());
    } catch {
      pdfLib = undefined;
      throw new Error('PDF tools could not load. Reload the app or choose a PNG or JPG of the sheet.');
    }
    let task, doc, closed = false;
    function destroy() {
      if (closed) return;
      closed = true;
      task?.destroy().catch(() => {});
    }
    try {
      task = pdf.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        useWorkerFetch: false,
        BinaryDataFactory: LocalPDFAssets,
        useSystemFonts: true,
        canvasMaxAreaInBytes: 64000000,
        stopAtErrors: true,
        verbosity: 0
      });
      doc = await task.promise;
    } catch (error) {
      destroy();
      if (error.name === 'PasswordException') throw new Error('This PDF is locked. Choose an unlocked copy or a PNG or JPG of the sheet.');
      throw new Error('This PDF could not be opened. Try a fresh PDF or a PNG or JPG of the sheet.');
    }
    return {
      pages: doc.numPages,
      destroy,
      async render(n = 1) {
        checkPage(n, doc.numPages, closed);
        let page;
        try {
          page = await doc.getPage(n);
          const size = page.getViewport({scale:1});
          const viewport = page.getViewport({scale:maxSide / Math.max(size.width, size.height)});
          return await raster(viewport.width, viewport.height, ctx =>
            page.render({canvasContext:ctx, viewport, background:'#fff'}).promise
          );
        } catch {
          throw new Error('Page ' + n + ' could not be displayed. Choose another sheet or export this page as a PNG or JPG.');
        } finally {
          page?.cleanup();
        }
      }
    };
  }

  async function openImage(file, type) {
    let image = new Image();
    const src = URL.createObjectURL(file.slice(0, file.size, type));
    const destroy = () => {
      image?.removeAttribute('src');
      image = null;
    };
    try {
      // Browsers apply the original camera orientation to natural dimensions
      // as well as drawImage. Re-encoding the canvas strips the EXIF data.
      image.src = src;
      await image.decode();
      const w = image.naturalWidth, h = image.naturalHeight;
      if (!w || !h) throw new Error('No image area.');
      const scale = Math.min(1, maxSide / Math.max(w, h));
      return {
        pages:1, destroy,
        async render(n = 1) {
          checkPage(n, 1, !image);
          try {
            return await raster(w * scale, h * scale, (ctx, width, height) => {
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(image, 0, 0, width, height);
            }, type);
          } catch {
            throw new Error('The image could not be displayed. Try a smaller PNG or JPG.');
          }
        }
      };
    } catch {
      destroy();
      throw new Error('The image could not be opened. Save a fresh copy as a PNG or JPG.');
    } finally {
      URL.revokeObjectURL(src);
    }
  }

  window.openPlanFile = async file => {
    if (!file?.size) throw new Error('Choose a PDF, PNG or JPG that is not empty.');
    if (file.size > 200 * 1024 * 1024) throw new Error('This file is over 200 MB. Export the court sheet by itself or choose a smaller image.');
    let header;
    try {
      header = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    } catch {
      throw new Error('This file is unavailable. Save a local copy and reopen it.');
    }
    if (header[0] === 255 && header[1] === 216 && header[2] === 255) return openImage(file, 'image/jpeg');
    if (header[0] === 137 && header[1] === 80 && header[2] === 78 && header[3] === 71) return openImage(file, 'image/png');
    if (String.fromCharCode(...header).includes('%PDF-')) return openPDF(file);
    throw new Error('Choose a PDF, PNG or JPG. Other file types are not supported.');
  };
})();
