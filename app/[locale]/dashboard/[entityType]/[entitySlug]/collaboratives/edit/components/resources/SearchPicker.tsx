'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Spinner, Tag, Text, TextField } from 'opub-ui';
import { useDebounceValue } from 'usehooks-ts';

export interface PickerItem {
  value: string;
  label: string;
  /** A second line that tells apart results with the same name. */
  hint?: string;
}

interface SearchPickerProps {
  name: string;
  label: string;
  placeholder: string;
  error?: string;
  selected: PickerItem[];
  onChange: (items: PickerItem[]) => void;
  search: (text: string) => Promise<PickerItem[]>;
}

const MIN_LETTERS = 2;

/**
 * Picks several items from a server search. opub-ui's Combobox keeps the list
 * it first got, so it cannot show results that arrive while someone types.
 * The results open inside the form, so the drawer never covers them.
 */
export function SearchPicker({
  name,
  label,
  placeholder,
  error,
  selected,
  onChange,
  search,
}: SearchPickerProps): React.ReactElement {
  const [text, setText] = useState('');
  const [picks, setPicks] = useState(0);
  const [query, setQuery] = useDebounceValue('', 300);
  const typed = text.trim();
  const searching = typed.length >= MIN_LETTERS;
  const results = useQuery(
    ['resource_picker', name, query],
    () => search(query),
    {
      enabled: query.length >= MIN_LETTERS,
    }
  );

  const type = (value: string): void => {
    setText(value);
    setQuery(value.trim());
  };

  const waiting = query !== typed || results.isLoading;
  const taken = new Set(selected.map((item) => item.value));
  const found = (results.data ?? []).filter((item) => !taken.has(item.value));

  return (
    <div className="flex flex-col gap-2">
      {/* TextField cannot be emptied from outside: a pick starts a new one. */}
      <TextField
        key={picks}
        autoFocus={picks > 0}
        name={name}
        label={label}
        requiredIndicator
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        error={error}
        onChange={type}
      />
      {searching ? (
        <div
          role="status"
          className="max-h-[240px] overflow-y-auto rounded-2 border-1 border-solid border-borderSubdued p-1"
        >
          {waiting ? (
            <div className="flex justify-center p-2">
              <Spinner />
            </div>
          ) : results.isError ? (
            <div className="flex flex-wrap items-center gap-2 p-2">
              <Text color="critical">The search did not work.</Text>
              <Button kind="tertiary" onClick={() => void results.refetch()}>
                Try again
              </Button>
            </div>
          ) : found.length === 0 ? (
            <div className="p-2">
              <Text color="subdued">No matches found.</Text>
            </div>
          ) : (
            <ul className="m-0 list-none p-0" aria-label={`${label} found`}>
              {found.map((item) => (
                <li key={item.value}>
                  <button
                    type="button"
                    className="border-none flex w-full cursor-pointer flex-col rounded-1 bg-transparent px-2 py-2 text-left hover:bg-baseGraySlateSolid3"
                    onClick={() => {
                      onChange([...selected, item]);
                      type('');
                      setPicks(picks + 1);
                    }}
                  >
                    <Text breakWord>{item.label}</Text>
                    {item.hint ? (
                      <Text variant="bodySm" color="subdued" breakWord>
                        {item.hint}
                      </Text>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {selected.map((item) => (
            <Tag
              key={item.value}
              value={item.value}
              accessibilityLabel={`Remove ${item.label}`}
              onRemove={(value) =>
                onChange(selected.filter((other) => other.value !== value))
              }
            >
              {item.label}
            </Tag>
          ))}
        </div>
      ) : null}
    </div>
  );
}
