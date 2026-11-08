import { act, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearMarks, focusField, mark, setFieldValue, setFileInput, setSelectValue } from '../../../src/lib/fill/dom';

afterEach(() => {
  clearMarks();
  document.body.innerHTML = '';
});

describe('setFieldValue', () => {
  it('updates a React-controlled input so React sees the change', () => {
    const seen: string[] = [];
    function Form() {
      const [v, setV] = useState('');
      return (
        <input
          aria-label="First name"
          value={v}
          onChange={(e) => {
            seen.push(e.target.value);
            setV(e.target.value);
          }}
        />
      );
    }
    const { getByLabelText } = render(<Form />);
    const input = getByLabelText('First name') as HTMLInputElement;
    act(() => setFieldValue(input, 'Jane'));
    expect(seen).toEqual(['Jane']);
    expect(input.value).toBe('Jane');
  });

  it('fills textareas and fires input and change', () => {
    const ta = document.createElement('textarea');
    document.body.append(ta);
    const events: string[] = [];
    ta.addEventListener('input', () => events.push('input'));
    ta.addEventListener('change', () => events.push('change'));
    setFieldValue(ta, 'Hello');
    expect(ta.value).toBe('Hello');
    expect(events).toEqual(['input', 'change']);
  });
});

describe('setFileInput', () => {
  it('attaches the file and fires change', () => {
    const input = document.createElement('input');
    input.type = 'file';
    document.body.append(input);
    const onChange = vi.fn();
    input.addEventListener('change', onChange);
    setFileInput(input, new File(['%PDF-'], 'jane-doe-resume-acme.pdf', { type: 'application/pdf' }));
    expect(input.files?.[0]?.name).toBe('jane-doe-resume-acme.pdf');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('setSelectValue', () => {
  const select = () => {
    const s = document.createElement('select');
    s.innerHTML = '<option value="">Select…</option><option value="de">Germany</option><option value="gh">Ghana</option>';
    document.body.append(s);
    return s;
  };

  it('picks the option whose text matches after normalizing', () => {
    const s = select();
    expect(setSelectValue(s, 'germany ')).toBe(true);
    expect(s.value).toBe('de');
  });

  it('refuses a partial match', () => {
    const s = select();
    expect(setSelectValue(s, 'Ger')).toBe(false);
    expect(s.value).toBe('');
  });
});

describe('marks', () => {
  it('draws badges in its own overlay and leaves the page elements untouched', () => {
    const input = document.createElement('input');
    input.className = 'site-input';
    document.body.append(input);
    mark(input, 'filled');
    mark(input, 'check');
    const host = document.querySelector('summit-marks');
    expect(host).not.toBeNull();
    const badges = Array.from(host!.shadowRoot!.querySelectorAll('.badge')).map((b) => b.textContent);
    expect(badges).toEqual(['check']);
    expect(input.className).toBe('site-input');
    expect(input.getAttribute('style')).toBeNull();
  });

  it('uses the words summit, check and you', () => {
    const els = ['filled', 'check', 'you'].map(() => document.body.appendChild(document.createElement('input')));
    mark(els[0]!, 'filled');
    mark(els[1]!, 'check');
    mark(els[2]!, 'you');
    const host = document.querySelector('summit-marks')!;
    expect(Array.from(host.shadowRoot!.querySelectorAll('.badge')).map((b) => b.textContent)).toEqual(['summit', 'check', 'you']);
  });

  it('clearMarks removes the overlay', () => {
    mark(document.body.appendChild(document.createElement('input')), 'you');
    clearMarks();
    expect(document.querySelector('summit-marks')).toBeNull();
  });
});

describe('focusField', () => {
  it('scrolls to and focuses the field', () => {
    const input = document.body.appendChild(document.createElement('input'));
    const scroll = vi.fn();
    input.scrollIntoView = scroll;
    focusField(input);
    expect(scroll).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(document.activeElement).toBe(input);
  });
});
