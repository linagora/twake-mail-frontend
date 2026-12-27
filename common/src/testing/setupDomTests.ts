import '@testing-library/jest-dom'
import './layoutStubs'

import { TextDecoder, TextEncoder } from 'node:util'

import { installObjectUrls } from './objectUrls'

// jsdom lacks the encoding API that react-router uses
Object.assign(globalThis, { TextDecoder, TextEncoder })

// jsdom has no object URLs (email body frames, inline images)
installObjectUrls()
