import { useState, type ReactElement } from 'react'
import { createBrowserRouter, createRoutesFromElements } from 'react-router'
import { RouterProvider } from 'react-router/dom'

import { appRouteElements } from './AppRoutes'

/**
 * The webmail: its own chunk, with every screen, that the facade of a
 * team mailbox does not load
 */
export function WebmailRouter(): ReactElement {
  // A data router: navigations of its routes can run as view transitions
  // (the `viewTransition` option of `navigate`)
  const [router] = useState(() =>
    createBrowserRouter(createRoutesFromElements(appRouteElements()))
  )

  return <RouterProvider router={router} />
}
