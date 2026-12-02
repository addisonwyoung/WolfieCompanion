import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** Exercise the visible listbox, including its disabled and pointer behavior. */
export async function chooseOption(combobox: HTMLElement, name: string | RegExp) {
  const user = userEvent.setup()
  await user.click(combobox)
  const listbox = screen.getByRole('listbox')
  await user.click(within(listbox).getByRole('option', { name, exact: true }))
}
