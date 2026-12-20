import '@testing-library/jest-dom/vitest'

import { configure } from '@testing-library/react'

import { installObjectUrls } from './objectUrls'

// A loaded runner takes over a second to show some screens: PdfPreview went
// past the default wait of 1 s once in a run of its folder
configure({ asyncUtilTimeout: 3000 })

// Object URLs kept by URL, so that tests can read what the app loads in a
// frame or an image (`readObjectUrl`)
installObjectUrls()
