import BaseJSDOMEnvironment from '@jest/environment-jsdom-abstract'
import type {
  EnvironmentContext,
  JestEnvironmentConfig
} from '@jest/environment'
import * as jsdom from 'jsdom'

import './jsdomScreen'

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
