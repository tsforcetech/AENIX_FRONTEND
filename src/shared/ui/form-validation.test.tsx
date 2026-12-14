import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { ProblemDetailsError } from '@/shared/api/problem-details';
import { TextField } from './Field';
import { FormErrorSummary, useFormValidation } from './FormValidation';
import { fixCountTitle, normaliseFieldPath, problemFieldErrors, serverErrorFor } from './form-validation';
import { ItemTable } from './ItemTable';

describe('form-validation helpers', () => {
  it('normalises server field paths to the form names', () => {
    expect(normaliseFieldPath('CustomerId')).toBe('customerId');
    expect(normaliseFieldPath('$.Lines[2].UnitSellingPrice')).toBe('lines.2.unitSellingPrice');
    expect(normaliseFieldPath('lines[0].quantity')).toBe('lines.0.quantity');
  });
  it('reads ProblemDetails field errors (first message each; body-level as a form message)', () => {
    const e = new ProblemDetailsError({
      status: 400,
      errors: { CustomerId: ['The customer is inactive.', 'x'], '': ['Check the form.'], Remarks: [] },
    });
    expect(problemFieldErrors(e)).toEqual({
      customerId: 'The customer is inactive.',
      __form: 'Check the form.',
    });
    expect(problemFieldErrors(new Error('x'))).toEqual({});
    expect(serverErrorFor({ customerId: 'a' }, 'CUSTOMERID')).toBe('a');
  });
  it('words the summary title', () => {
    expect(fixCountTitle(1)).toBe('1 thing needs fixing');
    expect(fixCountTitle(2)).toBe('2 things need fixing');
  });
});

function Demo({ serverError }: { serverError?: unknown }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const v = useFormValidation(
    { name: !name.trim() && 'Enter the name.', code: code.length > 3 && 'Use at most 3 letters.' },
    { serverError },
  );
  return (
    <form
      noValidate
      {...v.formProps}
      onSubmit={(e) => {
        e.preventDefault();
        v.validate();
      }}
    >
      <FormErrorSummary {...v.summary} />
      <TextField
        label="Name"
        name="name"
        value={name}
        error={v.error('name')}
        onChange={(e) => setName(e.target.value)}
      />
      <TextField
        label="Code"
        name="code"
        value={code}
        error={v.error('code')}
        onChange={(e) => setCode(e.target.value)}
      />
      <TextField label="Account" name="accountId" value="" error={v.error('accountId')} readOnly />
      <button type="submit">Save</button>
    </form>
  );
}

describe('useFormValidation', () => {
  it('shows a message after the field is left, then follows changes', async () => {
    render(<Demo />);
    const name = screen.getByRole('textbox', { name: 'Name' });
    await userEvent.click(name);
    expect(screen.queryByText('Enter the name.')).toBeNull();
    await userEvent.tab();
    const msg = screen.getByText('Enter the name.');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name.getAttribute('aria-describedby')).toContain(msg.id);
    await userEvent.type(name, 'Acme');
    expect(screen.queryByText('Enter the name.')).toBeNull();
    // Untouched fields stay quiet while typing elsewhere.
    expect(screen.queryByText('Use at most 3 letters.')).toBeNull();
  });

  it('on save lists every problem, focuses the summary, and a link focuses its field', async () => {
    render(<Demo />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Code' }), 'ABCD');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const summary = screen.getByRole('alert', { name: '2 things need fixing' });
    expect(summary).toHaveFocus();
    await userEvent.click(screen.getByRole('link', { name: 'Use at most 3 letters.' }));
    expect(screen.getByRole('textbox', { name: 'Code' })).toHaveFocus();
  });

  it('puts server field errors on the same fields and in the summary; unknown fields are plain text', () => {
    const err = new ProblemDetailsError({
      status: 400,
      errors: { AccountId: ['The account is closed.'], Branch: ['Branch is not yours.'] },
    });
    render(<Demo serverError={err} />);
    expect(screen.getByRole('textbox', { name: 'Account' })).toHaveAttribute('aria-invalid', 'true');
    const summary = screen.getByRole('alert', { name: '2 things need fixing' });
    expect(summary).toHaveFocus();
    expect(screen.getByRole('link', { name: 'The account is closed.' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Branch is not yours.' })).toBeNull();
    expect(screen.getByText('Branch is not yours.')).toBeInTheDocument();
  });
});

function Grid({ reorder = false }: { reorder?: boolean }) {
  const [rows, setRows] = useState([{ k: 1, a: 'x', b: '' }]);
  let next = 10;
  const blank = () => ({ k: next++, a: '', b: '' });
  return (
    <ItemTable
      caption="Lines"
      rows={rows}
      rowKey={(r) => r.k}
      columns={[
        { key: 'a', header: 'A' },
        { key: 'b', header: 'B' },
      ]}
      cell={(r, c, i) => (
        <input
          aria-label={`${c.key} ${i + 1}`}
          value={r[c.key as 'a' | 'b']}
          onChange={(e) =>
            setRows((rs) => rs.map((x, j) => (j === i ? { ...x, [c.key]: e.target.value } : x)))
          }
        />
      )}
      onAdd={() => setRows((rs) => [...rs, blank()])}
      onInsert={(i) => setRows((rs) => [...rs.slice(0, i + 1), blank(), ...rs.slice(i + 1)])}
      onRemove={(i) => setRows((rs) => rs.filter((_, j) => j !== i))}
      isRowEmpty={(r) => !r.a && !r.b}
      onMove={
        reorder
          ? (from, to) =>
              setRows((rs) => {
                const n = [...rs];
                const [m] = n.splice(from, 1);
                n.splice(to, 0, m!);
                return n;
              })
          : undefined
      }
    />
  );
}

describe('ItemTable keyboard', () => {
  it('Enter walks the cells and adds a line after the last cell; Ctrl+Backspace removes an empty line', async () => {
    render(<Grid />);
    screen.getByRole('textbox', { name: 'a 1' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('textbox', { name: 'b 1' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('textbox', { name: 'a 2' })).toHaveFocus();
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(screen.getByRole('textbox', { name: 'a 3' })).toHaveFocus();
    await userEvent.keyboard('{Control>}{Backspace}{/Control}');
    expect(screen.queryByRole('textbox', { name: 'a 3' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'a 2' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Move line 1' })).toBeNull();
  });

  it('Alt+↑/↓ move a line where order matters and keep focus on the same cell', async () => {
    render(<Grid reorder />);
    screen.getByRole('textbox', { name: 'a 1' }).focus();
    await userEvent.keyboard('{Enter}{Enter}');
    await userEvent.keyboard('second');
    await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}');
    expect(screen.getByRole('textbox', { name: 'a 1' })).toHaveValue('second');
    expect(screen.getByRole('textbox', { name: 'a 1' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Move line 2' })).toBeInTheDocument();
  });

  it('a multi-cell paste is handed to the screen with its start cell', () => {
    const onPaste = vi.fn(() => 2);
    render(
      <ItemTable
        caption="Lines"
        rows={[{ k: 1 }]}
        rowKey={(r) => r.k}
        columns={[{ key: 'a', header: 'A' }]}
        cell={() => (
          <div data-paste-field="qty">
            <input aria-label="qty" />
          </div>
        )}
        onAdd={() => undefined}
        onPaste={onPaste}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'qty' });
    fireEvent.paste(input, { clipboardData: { getData: () => '1\tx\n2\ty\n' } });
    expect(onPaste).toHaveBeenCalledWith({
      row: 0,
      field: 'qty',
      cells: [
        ['1', 'x'],
        ['2', 'y'],
      ],
    });
    onPaste.mockClear();
    fireEvent.paste(input, { clipboardData: { getData: () => 'single' } });
    expect(onPaste).not.toHaveBeenCalled();
  });
});
