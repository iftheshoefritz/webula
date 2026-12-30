import { fireEvent, render, screen } from '@testing-library/react';
import Button from '../../components/Button';

describe('Button (#3128)', () => {
  it('is a button of type "button" unless told otherwise', () => {
    render(
      <>
        <Button variant="secondary">Plain</Button>
        <Button variant="primary" type="submit">
          Submit
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Plain' })).toHaveAttribute('type', 'button');
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveAttribute('type', 'submit');
  });

  it('gives each variant its look and keeps the layout class of the caller', () => {
    render(
      <>
        <Button variant="primary">Primary</Button>
        <Button variant="secondary" className="w-full">
          Secondary
        </Button>
        <Button variant="icon" size="sm" aria-label="Close">
          ×
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Primary' })).toHaveClass('btn-primary');
    expect(screen.getByRole('button', { name: 'Secondary' })).toHaveClass('border', 'border-white/10', 'w-full');
    expect(screen.getByRole('button', { name: 'Secondary' })).not.toHaveClass('btn-secondary');
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass('btn-icon', 'btn-icon-sm');
  });

  it('makes a primary small with size="sm", and leaves the default primary as it was (#3155)', () => {
    render(
      <>
        <Button variant="primary" size="sm">
          Small
        </Button>
        <Button variant="primary">Default</Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Small' })).toHaveClass('btn-primary', 'px-2', 'py-1', 'text-3xs');
    expect(screen.getByRole('button', { name: 'Default' }).className).toBe('btn-primary disabled:opacity-50');
  });

  it('passes onClick and disabled through', () => {
    const onClick = jest.fn();
    render(
      <>
        <Button variant="secondary" onClick={onClick}>
          Go
        </Button>
        <Button variant="secondary" onClick={onClick} disabled>
          Stop
        </Button>
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeDisabled();
  });

  it('fills the danger variant with the theme red (#3130)', () => {
    render(
      <Button variant="danger" className="w-full">
        Overwrite
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Overwrite' });
    expect(button).toHaveClass('bg-danger', 'text-text-primary', 'px-3', 'py-1.5', 'text-2xs', 'w-full');
    expect(button).not.toHaveClass('btn-primary');
  });
});
