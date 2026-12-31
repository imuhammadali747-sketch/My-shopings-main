export default function SearchBar({ children, className = '', ...props }) {
  return (
    <form className={`ds-search ${className}`.trim()} role="search" {...props}>
      {children}
    </form>
  );
}
