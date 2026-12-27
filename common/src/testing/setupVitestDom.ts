import '@testing-library/jest-dom/vitest'

import { installObjectUrls } from './objectUrls'

// Object URLs kept by URL, so that tests can read what the app loads in a
// frame or an image (`readObjectUrl`)
installObjectUrls()
