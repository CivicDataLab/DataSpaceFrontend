import React from 'react';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  CheckboxGroup,
  Icon,
  Text,
} from 'opub-ui';

import { Icons } from '@/components/icons';
import { filterGroupTitle, filterValueLabel } from './filter-labels';
import GeographyFilter from './GeographyFilter';

interface FilterProps {
  setOpen?: (isOpen: boolean) => void;
  options: Record<string, { label: string; value: string }[]>;
  setSelectedOptions: (category: string, values: string[]) => void;
  selectedOptions: Record<string, string[]>;
  lockedFilters?: Record<string, string[]>;
}

const Filter: React.FC<FilterProps> = ({
  setOpen,
  options,
  setSelectedOptions,
  selectedOptions,
  lockedFilters = {},
}) => {
  const handleReset = () => {
    Object.keys(options).forEach((category) => {
      // Keep locked filters when resetting
      const locked = lockedFilters[category] || [];
      setSelectedOptions(category, locked);
    });
  };

  return (
    <div className="rounded-4 bg-surfaceDefault px-4 py-6 shadow-card">
      <div className="mb-5 flex justify-between">
        <div className="flex w-full justify-between">
          <div>
            <Text
              as="h2"
              variant="headingMd"
              className=" uppercase text-primaryText"
            >
              Filters
            </Text>
          </div>
          <div>
            <Button
              kind="tertiary"
              className=" font-medium text-secondaryText"
              onClick={handleReset}
            >
              RESET
            </Button>
          </div>
        </div>
        {setOpen && (
          <div className="align-center mx-3">
            <Button onClick={() => setOpen(false)} kind="tertiary">
              <Icon source={Icons.cross} size={24} color="default" />
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-col gap-5">
        {/* Geography Filter - Hierarchical */}
        <GeographyFilter
          selectedGeographies={selectedOptions['geographies'] || []}
          onGeographyChange={(geographies) =>
            setSelectedOptions('geographies', geographies)
          }
          geographyOptions={options['geographies'] || []}
        />

        {/* Other Filters */}
        {Object.entries(options)
          .filter(([category]) => category !== 'geographies')
          .map(([category, data], index) => (
            <div key={index}>
              <Accordion
                type="single"
                collapsible
                defaultValue={category}
                className="w-full"
              >
                <AccordionItem
                  value={category}
                  className=" border-surfaceDefault"
                >
                  <AccordionTrigger className="flex w-full flex-wrap items-center gap-2 rounded-1 bg-[#1F5F8D1A] px-3 py-[10px] hover:no-underline">
                    <Text fontWeight="medium">
                      {filterGroupTitle(category)}
                    </Text>
                  </AccordionTrigger>
                  <AccordionContent
                    className="flex w-full flex-col px-3 pb-0 pt-2"
                    style={{
                      backgroundColor: 'var(--base-pure-white)',
                      outline: '1px solid var(--base-pure-white)',
                    }}
                  >
                    <CheckboxGroup
                      name={category}
                      options={data.map((option) => ({
                        ...option,
                        label: filterValueLabel(category, option.value),
                        disabled:
                          lockedFilters[category]?.includes(option.value) ||
                          false,
                      }))}
                      title={undefined}
                      value={selectedOptions[category] || []}
                      onChange={(values) => {
                        // Prevent unselecting locked filters
                        const locked = lockedFilters[category] || [];
                        const newValues = values as string[];

                        // Ensure all locked values remain selected
                        const finalValues = Array.from(
                          new Set([...locked, ...newValues])
                        );

                        setSelectedOptions(category, finalValues);
                      }}
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          ))}
      </div>
    </div>
  );
};

export default Filter;
