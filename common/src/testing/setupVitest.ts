import { vi } from 'vitest'

// shortcut: shared test helpers (makeFakeAuthService, renderWithPaywall) call
// the global `jest` while both runners share them; they move to `vi` when Jest
// leaves the project. Testing Library also reads this global to advance fake
// timers in `waitFor`.
Object.assign(globalThis, { jest: vi })
