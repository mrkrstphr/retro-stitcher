import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import SizeCalculator from './SizeCalculator';

test('shows the finished and cut sizes for the selected fabric', async () => {
  render(<SizeCalculator width={28} height={14} />);

  expect(screen.getByRole('combobox')).toHaveValue('14-count Aida');
  expect(screen.getByText(/^2\.0 × 1\.0 in/)).toBeInTheDocument();
  expect(screen.getByText(/^8\.0 × 7\.0 in/)).toBeInTheDocument();

  await userEvent.selectOptions(screen.getByRole('combobox'), '11-count Aida');

  expect(screen.getByText(/^2\.5 × 1\.3 in/)).toBeInTheDocument();
});
