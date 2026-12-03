import { strings } from '@/content';
import { getMicState, initMidi, startMic, subscribeMicState } from '@/io';
import { useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { micOptionsOf } from '@/store/effects';
import { INPUT_SOURCES, useSettings, type InputSource } from '@/store/settings';
import { Button, Select } from '@/ui';

const copy = strings.inputSource;
const options = INPUT_SOURCES.map((value) => ({ value, label: copy[value] }));

function MicControl() {
  const mic = useSyncExternalStore(subscribeMicState, getMicState, getMicState);
  return (
    <div className="flex flex-wrap items-center gap-2 text-ui-sm">
      {mic.status !== 'running' && (
        <Button
          variant="secondary"
          disabled={mic.status === 'requesting'}
          onClick={() => {
            void startMic(micOptionsOf(useSettings.getState()));
          }}
        >
          {strings.device.micOn}
        </Button>
      )}
      <Link to="/device" className="text-primary-text underline">
        {strings.nav.device}
      </Link>
    </div>
  );
}

export function InputSourceSelect({
  compact = false,
  calibration = false,
}: {
  compact?: boolean;
  calibration?: boolean;
}) {
  const source = useSettings((state) => state.inputSource);

  function select(value: InputSource) {
    useSettings.getState().setInputSource(value);
    if (value === 'midi') void initMidi();
  }

  return (
    <div className={compact ? 'min-w-0 w-full max-w-44' : 'flex flex-wrap items-end gap-3'}>
      <Select
        aria-label={compact ? copy.title : undefined}
        label={compact ? undefined : copy.choose}
        options={options}
        value={source}
        onChange={select}
      />
      {!compact && !calibration && source === 'mic' && <MicControl />}
    </div>
  );
}
