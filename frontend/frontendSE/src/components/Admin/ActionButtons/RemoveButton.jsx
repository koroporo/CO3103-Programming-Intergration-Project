import './ActionButtons.css';
import './RemoveButton.css';

export default function RemoveButton({
  onClick,
  children = "Remove",
  ...rest
}) {
  return (
    <button
      type="button"
      className="table-btn table-btn--remove"
      onClick={onClick}
      {...rest}
    >
      {children}
    </button>
  );
}