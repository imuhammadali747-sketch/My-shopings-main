export default function SectionTitle({
  title,
  description,
  className = '',
  titleClassName = '',
  descriptionClassName = ''
}) {
  return (
    <div className={`ds-section-title ${className}`.trim()}>
      <h2 className={titleClassName}>{title}</h2>
      {description && <p className={descriptionClassName}>{description}</p>}
    </div>
  );
}
