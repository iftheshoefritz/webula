import { fireEvent, render, screen } from '@testing-library/react';
import ChoiceOption from '../../components/ChoiceOption';

describe('ChoiceOption (#3131)', () => {
  it('sets aria-pressed from selected and is a button of type "button"', () => {
    render(
      <>
        <ChoiceOption variant="row" selected>
          On
        </ChoiceOption>
        <ChoiceOption variant="row" selected={false}>
          Off
        </ChoiceOption>
      </>,
    );
    expect(screen.getByRole('button', { name: 'On' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Off' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'On' })).toHaveAttribute('type', 'button');
  });

  it('marks a selected row green and with a check mark, and gives it a tap area of 44 px', () => {
    render(
      <>
        <ChoiceOption variant="row" selected data-testid="on">
          On
        </ChoiceOption>
        <ChoiceOption variant="row" selected={false} data-testid="off">
          Off
        </ChoiceOption>
      </>,
    );
    const on = screen.getByTestId('on');
    const off = screen.getByTestId('off');
    expect(on).toHaveClass('border-accent', 'min-h-11');
    expect(off).toHaveClass('min-h-11');
    expect(off).not.toHaveClass('border-accent');
    expect(on.querySelector('[data-testid="choice-check"]')).not.toBeNull();
    expect(off.querySelector('[data-testid="choice-check"]')).toBeNull();
  });

  it('gives a selected image a green frame and its badge, or a check mark', () => {
    render(
      <>
        <ChoiceOption variant="image" selected badge={2} data-testid="ordered" />
        <ChoiceOption variant="image" selected data-testid="picked" />
        <ChoiceOption variant="image" selected={false} badge={3} data-testid="off" />
      </>,
    );
    expect(screen.getByTestId('ordered')).toHaveClass('border-accent');
    expect(screen.getByTestId('ordered')).toHaveTextContent('2');
    expect(screen.getByTestId('picked').querySelector('[data-testid="choice-check"]')).not.toBeNull();
    expect(screen.getByTestId('off')).toHaveClass('border-transparent');
    expect(screen.getByTestId('off')).toHaveTextContent('');
  });

  it('disables the option', () => {
    const onClick = jest.fn();
    render(
      <ChoiceOption variant="chip" selected={false} disabled onClick={onClick}>
        Chip
      </ChoiceOption>,
    );
    const chip = screen.getByRole('button', { name: 'Chip' });
    expect(chip).toBeDisabled();
    fireEvent.click(chip);
    expect(onClick).not.toHaveBeenCalled();
  });
});
