export default function Card({ children, className = 'card ds-card', style }) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}
