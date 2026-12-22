import type { ComponentProps } from 'react'
import { Link } from 'react-router-dom'

// opens a page of this site, or a store or news site in a new tab
export default function CardLink({ to, style, ...rest }: Omit<ComponentProps<'a'>, 'href'> & { to: string }) {
  const look = { display: 'block', color: 'inherit', textDecoration: 'none', ...style }
  if (/^https?:/.test(to)) return <a href={to} target="_blank" rel="noopener noreferrer" style={look} {...rest} />
  return <Link to={to} style={look} {...rest} />
}
