export default function Button({ children, className = '', type = 'button', ...props }) {
  return (
    <button className={`ds-button ${className}`.trim()} type={type} {...props}>
      {children}
    </button>
  );
}
