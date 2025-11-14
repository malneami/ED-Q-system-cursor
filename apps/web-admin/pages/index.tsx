import Link from 'next/link';

export default function Home() {
	return (
		<div style={{ fontFamily: 'ui-sans-serif, system-ui', padding: 24 }}>
			<h1>ED Q Admin</h1>
			<ul>
				<li><Link href="/registration">Registration (Import)</Link></li>
				<li><Link href="/triage">Triage</Link></li>
				<li><Link href="/flow">Flow Board</Link></li>
			</ul>
		</div>
	);
}


