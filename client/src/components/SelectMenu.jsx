import PropTypes from 'prop-types';
import { useEffect, useId, useRef, useState } from 'react';

export function DropdownChevron({ open }) {
  return (
    <svg
      aria-hidden="true"
      className={`dropdown-chevron ${open ? 'is-open' : ''}`}
      fill="none"
      height="14"
      viewBox="0 0 16 16"
      width="14"
    >
      <path
        d="M4 6l4 4 4-4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

DropdownChevron.propTypes = {
  open: PropTypes.bool.isRequired,
};

export function DropdownCheck() {
  return (
    <svg
      aria-hidden="true"
      className="dropdown-check"
      fill="none"
      height="14"
      viewBox="0 0 16 16"
      width="14"
    >
      <path
        d="M3.5 8.2L6.5 11.2L12.5 5.2"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.9"
      />
    </svg>
  );
}

export function useDropdownMenu({
  open,
  setOpen,
  itemCount,
  selectedIndex,
  wrapRef,
  triggerRef,
  itemRefs,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const index = selectedIndex >= 0 ? selectedIndex : 0;
    itemRefs.current[index]?.focus();

    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) setOpen(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open, selectedIndex, setOpen, wrapRef, itemRefs]);

  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  function handleKeyDown(event) {
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }

    const items = itemRefs.current.slice(0, itemCount).filter(Boolean);
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  return { handleBlur, handleKeyDown };
}

export function SelectMenu({
  ariaLabel,
  value,
  options,
  onChange,
  className = '',
  triggerClassName = '',
  menuClassName = '',
  align = 'right',
}) {
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const { handleBlur, handleKeyDown } = useDropdownMenu({
    open,
    setOpen,
    itemCount: options.length,
    selectedIndex,
    wrapRef,
    triggerRef,
    itemRefs,
  });

  function selectOption(nextValue) {
    setOpen(false);
    if (nextValue !== value) onChange(nextValue);
    triggerRef.current?.focus();
  }

  return (
    <div
      className={`dropdown-wrap ${className}`.trim()}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      ref={wrapRef}
    >
      <button
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={`dropdown-trigger ${open ? 'is-open' : ''} ${triggerClassName}`.trim()}
        onClick={() => setOpen((current) => !current)}
        ref={triggerRef}
        role="combobox"
        type="button"
      >
        <span className="dropdown-trigger-label">{selectedOption?.label}</span>
        <DropdownChevron open={open} />
      </button>
      <div
        aria-hidden={!open}
        aria-label={ariaLabel}
        className={`dropdown-menu dropdown-align-${align} ${open ? 'is-open' : ''} ${menuClassName}`.trim()}
        id={listboxId}
        inert={!open}
        role="listbox"
      >
        {options.map((option, index) => {
          const isSelected = option.value === value;
          return (
            <button
              aria-selected={isSelected}
              className={`dropdown-option ${isSelected ? 'is-selected' : ''}`}
              key={option.value}
              onClick={() => selectOption(option.value)}
              ref={(el) => {
                itemRefs.current[index] = el;
              }}
              role="option"
              tabIndex={-1}
              type="button"
            >
              <span>{option.label}</span>
              {isSelected && <DropdownCheck />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

SelectMenu.propTypes = {
  ariaLabel: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  options: PropTypes.arrayOf(
    PropTypes.shape({
      value: PropTypes.string.isRequired,
      label: PropTypes.string.isRequired,
    }),
  ).isRequired,
  onChange: PropTypes.func.isRequired,
  className: PropTypes.string,
  triggerClassName: PropTypes.string,
  menuClassName: PropTypes.string,
  align: PropTypes.oneOf(['left', 'right']),
};
