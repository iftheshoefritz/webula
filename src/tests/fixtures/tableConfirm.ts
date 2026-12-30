import { fireEvent, within } from '@testing-library/react';

// Answers the practice table's in-page confirm (`TableConfirm.tsx`, #1473) the way a spy on `window.confirm` did:
// each time the dialog opens, the returned mock is called with its message, and its return value presses the
// destructive button (true) or Cancel (false). `mockReturnValue` changes the answer, and
// `toHaveBeenCalledWith(message)` checks the message, so a test keeps its shape. The presses are real clicks on the
// rendered dialog.
const observers: MutationObserver[] = [];

afterEach(() => {
  observers.splice(0).forEach((observer) => observer.disconnect());
});

export function answerTableConfirm(answer: boolean): jest.Mock<boolean, [string]> {
  const confirm = jest.fn<boolean, [string]>().mockReturnValue(answer);
  const answered = new WeakSet<Element>();
  const observer = new MutationObserver(() => {
    const dialog = document.querySelector('[data-testid="table-confirm"]');
    if (!dialog || answered.has(dialog)) return;
    answered.add(dialog);
    const ok = confirm(dialog.querySelector('p')?.textContent ?? '');
    const box = within(dialog as HTMLElement);
    fireEvent.click(ok ? box.getByTestId('table-confirm-ok') : box.getByRole('button', { name: 'Cancel' }));
  });
  observer.observe(document.body, { childList: true, subtree: true });
  observers.push(observer);
  return confirm;
}
