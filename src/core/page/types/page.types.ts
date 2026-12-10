import type { Page } from 'playwright';

export type PageMethods = Page;
export type ClickOptions = Parameters<PageMethods['click']>[1];
export type FillOptions = Parameters<PageMethods['fill']>[2];
export type TypeOptions = Parameters<PageMethods['type']>[2];
export type PressOptions = Parameters<PageMethods['press']>[2];
export type CheckOptions = Parameters<PageMethods['check']>[1];
export type UncheckOptions = Parameters<PageMethods['uncheck']>[1];
export type HoverOptions = Parameters<PageMethods['hover']>[1];
export type FocusOptions = Parameters<PageMethods['focus']>[1];
export type TapOptions = Parameters<PageMethods['tap']>[1];
export type DragAndDropOptions = Parameters<PageMethods['dragAndDrop']>[2];
export type PageScreenshotOptions = Parameters<PageMethods['screenshot']>[0];
export type PdfOptions = Parameters<PageMethods['pdf']>[0];
export type SelectOptionValue = Parameters<PageMethods['selectOption']>[1];
export type SelectOptionOptions = Parameters<PageMethods['selectOption']>[2];
export type GotoOptions = Parameters<PageMethods['goto']>[1];
export type WaitForNavigationOptions = Parameters<PageMethods['waitForNavigation']>[0];
export type ScriptTagOptions = Parameters<PageMethods['addScriptTag']>[0];
export type StyleTagOptions = Parameters<PageMethods['addStyleTag']>[0];
export type WaitForFunctionOptions = Parameters<PageMethods['waitForFunction']>[1];
export type WaitForURLOptions = Parameters<PageMethods['waitForURL']>[1];
export type ReloadOptions = Parameters<PageMethods['reload']>[0];
export type GoBackOptions = Parameters<PageMethods['goBack']>[0];
export type GoForwardOptions = Parameters<PageMethods['goForward']>[0];
export type SetContentOptions = Parameters<PageMethods['setContent']>[1];
export type EmulateMediaOptions = Parameters<PageMethods['emulateMedia']>[0];
export type CloseOptions = Parameters<PageMethods['close']>[0];

export interface MonitoredPageOptions {
  taskName: string;
  /** Milliseconds; default 30000. */
  defaultSelectorTimeout?: number;
  /** Milliseconds; default 30000. */
  defaultNavigationTimeout?: number;
}

export interface MonitoredPageState {
  taskName: string;
  /** Milliseconds. */
  defaultSelectorTimeout: number;
  /** Milliseconds. */
  defaultNavigationTimeout: number;
}
