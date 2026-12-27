import { createRequire } from 'node:module'
import path from 'node:path'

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
// and window.screen. Loaded by jsdomEnvironment (Jest) and by the jsdom
// project of Vitest. shortcut: an internal module of jsdom; layoutStubs fails
// if an upgrade of jsdom stops reading it
const screen = createRequire(path.join(process.cwd(), 'package.json'))(
  'jsdom/lib/jsdom/living/window/environment.js'
) as ScreenEnvironment
const DESKTOP = { width: 1280, height: 800 }
screen.getScreenSize = window =>
  window?._document._isDestroyed === true ? screen.emptySize : DESKTOP
