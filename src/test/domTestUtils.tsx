import { JSDOM } from "jsdom";
import React, { act } from "react";
import type { Root } from "react-dom/client";

interface RenderResult {
  container: HTMLElement;
  root: Root;
  cleanup: () => void;
}

export function setupDom(url = "http://localhost/") {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url,
    pretendToBeVisual: true,
  });
  class ResizeObserverPolyfill {
    observe() {
      // jsdom has no layout engine; tests only need components to mount.
    }
    unobserve() {
      // jsdom has no layout engine; tests only need components to mount.
    }
    disconnect() {
      // jsdom has no layout engine; tests only need components to mount.
    }
  }
  const globals = {
    window: dom.window,
    document: dom.window.document,
    DOMRect: dom.window.DOMRect,
    Node: dom.window.Node,
    Element: dom.window.Element,
    HTMLElement: dom.window.HTMLElement,
    HTMLInputElement: dom.window.HTMLInputElement,
    HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
    HTMLButtonElement: dom.window.HTMLButtonElement,
    Event: dom.window.Event,
    InputEvent: dom.window.InputEvent,
    KeyboardEvent: dom.window.KeyboardEvent,
    MouseEvent: dom.window.MouseEvent,
    navigator: dom.window.navigator,
    MutationObserver: dom.window.MutationObserver,
    ResizeObserver: dom.window.ResizeObserver || ResizeObserverPolyfill,
    requestAnimationFrame: dom.window.requestAnimationFrame || ((callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 16)),
    cancelAnimationFrame: dom.window.cancelAnimationFrame || ((handle: number) => window.clearTimeout(handle)),
  };
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  Object.defineProperty(dom.window.HTMLElement.prototype, "attachEvent", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(dom.window.HTMLElement.prototype, "detachEvent", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(dom.window, "ResizeObserver", {
    configurable: true,
    writable: true,
    value: globals.ResizeObserver,
  });
  Object.defineProperty(dom.window, "requestAnimationFrame", {
    configurable: true,
    writable: true,
    value: globals.requestAnimationFrame,
  });
  Object.defineProperty(dom.window, "cancelAnimationFrame", {
    configurable: true,
    writable: true,
    value: globals.cancelAnimationFrame,
  });
  Object.defineProperty(dom.window.HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(options?: ScrollToOptions | number, y?: number) {
      if (typeof options === "number") {
        this.scrollTop = y || 0;
        return;
      }
      this.scrollTop = Number(options?.top || 0);
    },
  });
  Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
    configurable: true,
    writable: true,
    value: true,
  });
  return dom;
}

export async function renderReact(element: React.ReactElement): Promise<RenderResult> {
  const { createRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  return {
    container,
    root,
    cleanup: () => {
      const activeWindow = window;
      act(() => root.unmount());
      container.remove();
      activeWindow.close();
      const handles = (globalThis.process as unknown as { _getActiveHandles?: () => Array<{ constructor?: { name?: string }; unref?: () => void }> })._getActiveHandles?.() || [];
      for (const handle of handles) {
        if (handle.constructor?.name === "MessagePort") handle.unref?.();
      }
    },
  };
}

export async function click(element: Element) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

export async function input(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  await act(async () => {
    element.focus();
    const prototype = Object.getPrototypeOf(element);
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    descriptor?.set?.call(element, value);
    element.dispatchEvent(new InputEvent("input", { bubbles: true, data: value, inputType: "insertText" }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

export async function keyDown(element: Element, key: string, options: KeyboardEventInit = {}) {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
  });
}
