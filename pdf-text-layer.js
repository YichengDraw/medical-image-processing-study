/* Selectable, cancellable PDF text overlay for the bundled PDF.js 3.11 build. */
(function (root) {
  "use strict";

  class StudyPDFTextLayer {
    constructor() {
      this.generation = 0;
      this.task = null;
      this.container = null;
      this.layer = null;
      this.textCache = new WeakMap();
    }

    // Cancelling also invalidates getTextContent(), which has no cancellation API.
    cancel() {
      this.generation += 1;
      if (this.task) {
        this.task.cancel();
        this.task = null;
      }
    }

    clear(container = this.container) {
      this.cancel();
      if (this.layer) this.layer.remove();
      this.layer = null;
      if (container) {
        container.replaceChildren();
        container.dataset.textState = "idle";
      }
    }

    /**
     * @returns {Promise<{status: string, layer?: HTMLElement,
     *   textDivs?: HTMLElement[], textContentItemsStr?: string[]}>}
     * A cancelled render resolves with status="cancelled". Other failures reject,
     * so callers can keep the already-rendered PDF visible and report the error.
     */
    async render(page, viewport, container) {
      this.clear(container);
      const generation = this.generation;
      const pdfjs = root.pdfjsLib;
      if (!pdfjs?.renderTextLayer) throw new Error("PDF 文字选择组件未载入");
      this.container = container;
      container.classList.add("pdf-text-layer-host");
      container.dataset.textState = "loading";
      let layer;
      try {
        let pending = this.textCache.get(page);
        if (!pending) {
          pending = page.getTextContent({ includeMarkedContent: true });
          this.textCache.set(page, pending);
          pending.catch(() => this.textCache.delete(page));
        }
        const content = await pending;
        if (this.generation !== generation) return { status: "cancelled" };

        // Each generation gets its own node. A late PDF.js task can only write
        // into its detached node, never into a newer page's selection layer.
        layer = document.createElement("div");
        layer.className = "study-pdf-text-layer textLayer";
        layer.style.setProperty("--scale-factor", String(viewport.scale));
        layer.setAttribute("role", "presentation");
        container.replaceChildren(layer);
        this.layer = layer;
        const textDivs = [];
        const textContentItemsStr = [];
        const task = pdfjs.renderTextLayer({
          textContentSource: content,
          container: layer,
          viewport,
          textDivs,
          textContentItemsStr,
          isOffscreenCanvasSupported: true
        });
        this.task = task;
        await task.promise;
        if (this.generation !== generation) {
          layer.remove();
          return { status: "cancelled" };
        }
        this.task = null;

        const end = document.createElement("div");
        end.className = "endOfContent";
        end.setAttribute("aria-hidden", "true");
        layer.append(end);
        layer.addEventListener("pointerdown", event => {
          if (event.button !== 0) return;
          // PDF.js' sentinel prevents selection flicker at line boundaries.
          // Use clientY because the measured bounds are viewport-relative.
          if (event.target !== layer && viewport.rotation % 180 === 0) {
            const bounds = layer.getBoundingClientRect();
            if (bounds.height) {
              const position = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
              end.style.top = `${position * 100}%`;
            }
          }
          end.classList.add("active");
        });
        const resetEnd = () => {
          end.style.top = "";
          end.classList.remove("active");
        };
        layer.addEventListener("pointerup", resetEnd);
        layer.addEventListener("pointercancel", resetEnd);
        layer.addEventListener("pointerleave", resetEnd);

        const status = textContentItemsStr.some(text => text.trim()) ? "ready" : "empty";
        container.dataset.textState = status;
        return { status, layer, textDivs, textContentItemsStr };
      } catch (error) {
        if (this.generation !== generation || error?.name === "AbortException") {
          layer?.remove();
          return { status: "cancelled" };
        }
        this.task = null;
        layer?.remove();
        this.layer = null;
        container.dataset.textState = "error";
        throw error;
      }
    }
  }

  root.StudyPDFTextLayer = StudyPDFTextLayer;
})(window);
