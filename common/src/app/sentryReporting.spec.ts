import {
  registerSentryReporter,
  reportRenderError,
  stopSentryReporting
} from './sentryReporting'

describe('sentryReporting', () => {
  it('does nothing before the SDK is loaded', () => {
    expect(() => {
      reportRenderError(new Error('boom'), '')
      stopSentryReporting()
    }).not.toThrow()
  })

  it('hands the errors and the stop to the SDK once loaded', () => {
    const reporter = {
      captureRenderError: jest.fn(),
      stop: jest.fn(() => Promise.resolve())
    }
    registerSentryReporter(reporter)
    const error = new Error('boom')

    reportRenderError(error, 'at Page')
    stopSentryReporting()

    expect(reporter.captureRenderError).toHaveBeenCalledWith(error, 'at Page')
    expect(reporter.stop).toHaveBeenCalledTimes(1)
  })
})
