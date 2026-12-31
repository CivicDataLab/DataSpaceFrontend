'use client';

import { IconChevronRight } from '@tabler/icons-react';
import { Icon } from 'opub-ui';

import { ResourceSheet } from './ResourceSheet';
import { ResourceText, ResourceTile } from './ResourceTile';
import type { ResourceKind } from './types';

const CHOICES: Array<{ kind: ResourceKind; title: string; detail: string }> = [
  {
    kind: 'dataset',
    title: 'Create Dataset',
    detail: 'Create a new dataset and connect it to this Collaborative.',
  },
  {
    kind: 'publication',
    title: 'Add Publication',
    detail:
      'Upload a report, presentation, reading material, or other supporting content.',
  },
  {
    kind: 'event',
    title: 'Add Event',
    detail: 'Add an event and connect it to this Collaborative.',
  },
  {
    kind: 'usecase',
    title: 'Create Use Case',
    detail: 'Create a new use case and connect it to this Collaborative.',
  },
];

interface AddResourceChooserProps {
  open: boolean;
  onClose: () => void;
  onChoose: (kind: ResourceKind) => void;
}

export function AddResourceChooser({
  open,
  onClose,
  onChoose,
}: AddResourceChooserProps): React.ReactElement {
  return (
    <ResourceSheet
      open={open}
      onClose={onClose}
      title="Add Resource"
      intro="Create a new resource and connect it to this Collaborative."
    >
      <div className="flex flex-col gap-3">
        {CHOICES.map(({ kind, title, detail }) => (
          <button
            key={kind}
            type="button"
            onClick={() => onChoose(kind)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-[14px] border-1 border-solid border-baseGraySlateSolid6 bg-white p-4 hover:bg-baseGraySlateSolid2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaryBlue"
          >
            <ResourceTile kind={kind} />
            <ResourceText title={title} detail={detail} />
            <Icon source={IconChevronRight} size={18} color="subdued" />
          </button>
        ))}
      </div>
    </ResourceSheet>
  );
}
