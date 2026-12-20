import BaseJSDOMEnvironment from '@jest/environment-jsdom-abstract'
import type {
  EnvironmentContext,
  JestEnvironmentConfig
} from '@jest/environment'
import { createRequire } from 'node:module'

import * as jsdom from 'jsdom'

interface ScreenEnvironment {
  emptySize: { width: number; height: number }
  getScreenSize: (window?: { _document: { _isDestroyed: boolean } }) => {
    width: number
    height: number
  }
}

// jsdom applies the CSS media queries for a fixed 1024 x 768 screen, a tablet
// to the app, and gives no way to change it: the specs describe a desktop
// (useScreenSize without matchMedia). The same size gives window.innerWidth
// and window.screen. shortcut: an internal module of jsdom; setupDomTests
// fails if an upgrade of jsdom stops reading it
const screen = createRequire(__filename)(
  'jsdom/lib/jsdom/living/window/environment.js'
) as ScreenEnvironment
const DESKTOP = { width: 1280, height: 800 }
screen.getScreenSize = window =>
  window?._document._isDestroyed === true ? screen.emptySize : DESKTOP

/**
 * jsdom without the Fetch API classes (`Response`, `Headers`, `Request`) the
 * JMAP client relies on: they are borrowed from Node, so that the tests can
 * answer its requests with a fake JMAP server (`fakeJmapServer.ts`).
 *
 * Built on Jest's abstract environment rather than `jest-environment-jsdom`,
 * which pins jsdom 26: this one runs on the jsdom the project depends on.
 * Since jsdom 30 there is no `ResourceLoader`, which the base class builds when
 * `testEnvironmentOptions.userAgent` is set: leave that option out.
 *
 * Default export: Jest loads test environments that way.
 */
export default class JsdomWithFetchEnvironment extends BaseJSDOMEnvironment {
  constructor(config: JestEnvironmentConfig, context: EnvironmentContext) {
    super(config, context, jsdom)
    Object.assign(this.global, { Headers, Request, Response })
  }
}
