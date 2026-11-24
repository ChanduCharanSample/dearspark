import { useEffect, useId, useState } from 'react';
import { Flag } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Field, Textarea } from '../ui/Field.jsx';
import { REPORT_REASONS } from '../../utils/constants.js';
import { cx } from '../../utils/cx.js';
import s from './ReportModal.module.css';

/**
 * A quiet, non-accusatory report flow: one reason, an optional note,
 * and a clear promise that the author never sees who reported them.
 */
export function ReportModal({ open, onClose, onSubmit, submitting = false }) {
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const name = useId();

  useEffect(() => {
    if (open) {
      setReason('');
      setDescription('');
      setError('');
    }
  }, [open]);

  const submit = () => {
    if (!reason) {
      setError('Choose a reason so our moderators know what to look for.');
      return;
    }
    setError('');
    onSubmit?.({ reason, description: description.trim() });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Report this Spark"
      description="Our moderators read every report. Nothing you share here is ever shown to the person who wrote it."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="danger" icon={Flag} onClick={submit} loading={submitting}>
            Send report
          </Button>
        </>
      }
    >
      <fieldset className={s.fieldset}>
        <legend className={s.legend}>What should we look at?</legend>

        <div className={s.options}>
          {REPORT_REASONS.map((item) => (
            <label key={item.key} className={cx(s.option, reason === item.key && s.optionOn)}>
              <input
                type="radio"
                name={name}
                value={item.key}
                checked={reason === item.key}
                onChange={() => {
                  setReason(item.key);
                  setError('');
                }}
                className={s.radio}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>

        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : null}
      </fieldset>

      <Field
        label="Anything else we should know?"
        hint="Optional — one sentence helps our moderators act faster."
        className={s.note}
      >
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            rows={3}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What felt off about this Spark?"
          />
        )}
      </Field>
    </Modal>
  );
}

export default ReportModal;
