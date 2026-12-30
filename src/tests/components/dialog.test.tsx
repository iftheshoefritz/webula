import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import Dialog from '../../components/Dialog';
import { LAYER_CARD_PREVIEW, LAYER_MODAL, LAYER_MODAL_BACKDROP, LAYER_NESTED_MODAL, LAYER_NESTED_MODAL_BACKDROP } from '../../lib/layers';

// The shared dialog (#3129): the backdrop and the box on their layers, the X, the backdrop and Escape, the fixed
// footer, and `role="menu"`.

describe('Dialog (#3129)', () => {
  it('renders the backdrop and the box on the two modal layers', () => {
    render(
      <Dialog onClose={() => {}} label="Invented" backdropLabel="Close invented" title="Invented" maxWidth="20rem" testId="invented">
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Close invented' }).className).toContain(LAYER_MODAL_BACKDROP);
    const box = screen.getByRole('dialog', { name: 'Invented' });
    expect(box).toHaveAttribute('data-testid', 'invented');
    expect(box.className).toContain(LAYER_MODAL);
    expect(within(box).getByRole('heading', { name: 'Invented' })).toBeInTheDocument();
  });

  // A dialog over a dialog (#3130): its backdrop covers the box below, and both stay under the card preview.
  it('puts a nested dialog on the two layers above the modal box', () => {
    const z = (layer: string) => Number(layer.match(/\d+/)![0]);
    expect(z(LAYER_MODAL_BACKDROP)).toBeLessThan(z(LAYER_MODAL));
    expect(z(LAYER_MODAL)).toBeLessThan(z(LAYER_NESTED_MODAL_BACKDROP));
    expect(z(LAYER_NESTED_MODAL_BACKDROP)).toBeLessThan(z(LAYER_NESTED_MODAL));
    expect(z(LAYER_NESTED_MODAL)).toBeLessThan(z(LAYER_CARD_PREVIEW));
    render(
      <Dialog onClose={() => {}} label="Nested" backdropLabel="Close nested" maxWidth="20rem" nested>
        <p>Body</p>
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Close nested' }).className).toContain(LAYER_NESTED_MODAL_BACKDROP);
    expect(screen.getByRole('dialog', { name: 'Nested' }).className).toContain(LAYER_NESTED_MODAL);
  });

  it('closes once by the X, once by the backdrop and once by Escape', () => {
    const onClose = jest.fn();
    render(
      <Dialog onClose={onClose} label="Invented" backdropLabel="Close invented" maxWidth="20rem">
        <p>Body</p>
      </Dialog>,
    );
    fireEvent.click(screen.getByTestId('panel-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close invented' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('closes only the newer of two dialogs on Escape', () => {
    const older = jest.fn();
    const newer = jest.fn();
    render(
      <>
        <Dialog onClose={older} label="Older" backdropLabel="Close older" maxWidth="20rem">
          <p>Older</p>
        </Dialog>
        <Dialog onClose={newer} label="Newer" backdropLabel="Close newer" maxWidth="20rem">
          <p>Newer</p>
        </Dialog>
      </>,
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(newer).toHaveBeenCalledTimes(1);
    expect(older).not.toHaveBeenCalled();
  });

  it('keeps the header and the footer outside the scrolling body', () => {
    render(
      <Dialog
        onClose={() => {}}
        label="Invented"
        backdropLabel="Close invented"
        title="Invented"
        maxWidth="20rem"
        bodyTestId="invented-scroll"
        footer={<button type="button">Done</button>}
      >
        <p>Body</p>
      </Dialog>,
    );
    const body = screen.getByTestId('invented-scroll');
    expect(body.className).toContain('overflow-y-auto');
    expect(body).toHaveTextContent('Body');
    expect(body).not.toContainElement(screen.getByRole('button', { name: 'Done' }));
    expect(body).not.toContainElement(screen.getByTestId('panel-close'));
    expect(screen.getByTestId('dialog-footer')).toContainElement(screen.getByRole('button', { name: 'Done' }));
  });

  it('passes role="menu" through, with the X a plain button', () => {
    render(
      <Dialog onClose={() => {}} label="Actions" backdropLabel="Close the list" role="menu" compact portal maxWidth="18rem">
        <button type="button" role="menuitem">
          Take
        </button>
      </Dialog>,
    );
    const menu = screen.getByRole('menu', { name: 'Actions' });
    expect(within(menu).getByRole('menuitem', { name: 'Take' })).toBeInTheDocument();
    expect(within(menu).getByTestId('panel-close')).not.toHaveAttribute('role');
  });
});
