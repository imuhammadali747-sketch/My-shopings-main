export default function Input({ as: Element = 'input', className = '', ...props }) {
  return <Element className={`ds-input ${className}`.trim()} {...props} />;
}
