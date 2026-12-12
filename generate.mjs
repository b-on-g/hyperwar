import fs from 'node:fs'

const T = 60
const C = [ 400, 700 ]
const RS = 610
const PHI_A = -31.4
const PHI_B = 31.4

const rad = d => d * Math.PI / 180
const deg = r => r * 180 / Math.PI
const rnd = x => Math.round( x * 10 ) / 10
const k = t => +( Math.max( 0, Math.min( T, t ) ) / T ).toFixed( 5 )
const polar = ( phi, r ) => [ C[0] + r * Math.sin( rad( phi ) ), C[1] - r * Math.cos( rad( phi ) ) ]
const toPolar = ( [ x, y ] ) => [ deg( Math.atan2( x - C[0], C[1] - y ) ), Math.hypot( x - C[0], y - C[1] ) ]
const lerp = ( a, b, f ) => [ a[0] + ( b[0] - a[0] ) * f, a[1] + ( b[1] - a[1] ) * f ]
const dist = ( a, b ) => Math.hypot( a[0] - b[0], a[1] - b[1] )
const pt = p => `${ rnd( p[0] ) } ${ rnd( p[1] ) }`
const pts = a => a.map( p => `${ rnd( p[0] ) },${ rnd( p[1] ) }` ).join( ' ' )
const inside = wins => t => wins.some( ( [ a, b ] ) => t >= a && t < b )

let seed = 7
const random = () => {
	seed = ( seed + 0x6D2B79F5 ) | 0
	let x = Math.imul( seed ^ ( seed >>> 15 ), 1 | seed )
	x = ( x + Math.imul( x ^ ( x >>> 7 ), 61 | x ) ) ^ x
	return ( ( x ^ ( x >>> 14 ) ) >>> 0 ) / 4294967296
}

const BREAKS = [ 8 ]

function norm( fr ) {
	const out = [ ...fr ]
	if( out[0][0] > 0 ) out.unshift( [ 0, out[0][1] ] )
	if( out.at( -1 )[0] < T ) out.push( [ T, out.at( -1 )[1] ] )
	let last = 0
	const kt = out.map( ( [ t ] ) => ( last = Math.max( last, k( t ) ) ) )
	kt[0] = 0
	kt[ kt.length - 1 ] = 1
	return { values: out.map( f => f[1] ).join( ';' ), keyTimes: kt.join( ';' ) }
}

function anim( attr, fr, mode = '' ) {
	const { values, keyTimes } = norm( fr )
	return `<animate attributeName="${ attr }" dur="${ T }s" repeatCount="indefinite"${ mode ? ` calcMode="${ mode }"` : '' } values="${ values }" keyTimes="${ keyTimes }"/>`
}

function animT( type, fr ) {
	const { values, keyTimes } = norm( fr )
	return `<animateTransform attributeName="transform" type="${ type }" dur="${ T }s" repeatCount="indefinite" values="${ values }" keyTimes="${ keyTimes }"/>`
}

function state( attr, fn, map = v => v ) {
	const fr = []
	let prev
	for( let t = 0; t <= T + 1e-9; t = +( t + .05 ).toFixed( 3 ) ) {
		const v = map( fn( t ) )
		if( v !== prev ) fr.push( [ t, v ] )
		prev = v
	}
	if( fr.length === 1 ) return ''
	return anim( attr, fr, 'discrete' )
}

const show = wins => state( 'opacity', inside( wins ), v => v ? 1 : 0 )

function sample( fn, t0, t1, dt = .1 ) {
	const ts = new Set( [ t0, t1 ] )
	for( let t = t0; t < t1; t = +( t + dt ).toFixed( 3 ) ) ts.add( t )
	for( const b of BREAKS ) if( b > t0 && b < t1 ) ts.add( b )
	const fr = []
	for( const t of [ ...ts ].sort( ( a, b ) => a - b ) ) {
		if( BREAKS.includes( t ) ) fr.push( [ t, fn( t - 1e-6 ) ] )
		fr.push( [ t, fn( t ) ] )
	}
	return fr
}

function along( line, f ) {
	const lens = line.slice( 1 ).map( ( p, i ) => dist( line[i], p ) )
	let rest = lens.reduce( ( a, b ) => a + b, 0 ) * Math.max( 0, Math.min( 1, f ) )
	for( let i = 0; i < lens.length; ++i ) {
		if( rest <= lens[i] || i === lens.length - 1 ) return lerp( line[i], line[ i + 1 ], lens[i] ? Math.min( 1, rest / lens[i] ) : 0 )
		rest -= lens[i]
	}
}

const length = line => line.slice( 1 ).reduce( ( s, p, i ) => s + dist( line[i], p ), 0 )
const arc = ( a, b, r ) => {
	const n = Math.max( 2, Math.ceil( Math.abs( b - a ) ) + 1 )
	return Array.from( { length: n }, ( _, i ) => polar( a + ( b - a ) * i / ( n - 1 ), r ) )
}

const bump = phi => {
	const a = Math.abs( phi )
	return a < 5 ? 1 : a > 11 ? 0 : ( 1 + Math.cos( Math.PI * ( a - 5 ) / 6 ) ) / 2
}
const coast = phi => Math.max(
	392 + 48 * bump( phi ) + 4 * Math.sin( phi * .5 + 1 ) + 3 * Math.sin( phi * 1.3 + 2 ),
	480 - ( 50 - Math.abs( phi ) ) * 14,
)
const BORDERS = [ [ -19, .3 ], [ -7.5, 1.7 ], [ 7.5, 2.9 ], [ 19, 4.1 ] ]
const borderPhi = ( i, r ) => {
	const [ base, s ] = BORDERS[i]
	return base + 1.6 * Math.sin( r * .07 + s ) + .9 * Math.sin( r * .19 + 2 * s )
}
const borderLine = i => {
	const line = []
	for( let r = 487; ; r -= 2 ) {
		const phi = borderPhi( i, r )
		if( r <= coast( phi ) ) { line.push( polar( phi, coast( phi ) ) ); break }
		line.push( polar( phi, Math.min( r, 480 ) ) )
	}
	return line
}
const country = p => {
	const [ phi, r ] = toPolar( p )
	const rr = Math.max( 380, Math.min( 480, r ) )
	return BORDERS.filter( ( _, i ) => phi > borderPhi( i, rr ) ).length
}
const onGround = p => {
	const [ phi, r ] = toPolar( p )
	return r <= 522 && ( r >= 480 || r >= coast( phi ) - 2 )
}

const satPhi = t => t < 8 ? -58 + 14.5 * t : -58 + 14.5 * ( Math.min( t, 12 ) - 8 )
const satPos = t => polar( satPhi( t ), RS )

const t0 = 15.5, t1 = 27, R = 118
const LAUNCH = [ [ 185, 262 ], [ 205, 255 ], [ 595, 255 ], [ 615, 262 ] ]
const PATROL = [
	{ c: [ 228, 188 ], a: [ 42, 22 ], T: 6.1, p: 0 },
	{ c: [ 340, 132 ], a: [ 48, 14 ], T: 5.2, p: 1.2 },
	{ c: [ 460, 132 ], a: [ 48, 14 ], T: 6.6, p: 2.9 },
	{ c: [ 572, 188 ], a: [ 42, 22 ], T: 5.4, p: 4.4 },
]
const patrol = ( i, t ) => {
	const d = PATROL[i], w = 2 * Math.PI * ( t - t0 ) / d.T + d.p
	return [ d.c[0] + d.a[0] * Math.sin( w ), d.c[1] + d.a[1] * Math.cos( w ) ]
}
const drone = ( i, t ) => {
	if( t < 14 ) return LAUNCH[i]
	if( t < t0 ) return lerp( LAUNCH[i], patrol( i, t0 ), ( t - 14 ) / ( t0 - 14 ) )
	if( t <= t1 ) return patrol( i, t )
	const p = patrol( i, t1 )
	return [ p[0], p[1] + 160 * Math.min( 1, ( t - t1 ) / 1.4 ) ]
}

const NODES = {
	A: () => polar( PHI_A, 516 ),
	B: () => polar( PHI_B, 516 ),
	SAT: t => polar( satPhi( t ), RS + 24 ),
	D1: t => { const p = drone( 0, t ); return [ p[0], p[1] - 15 ] },
	D2: t => { const p = drone( 1, t ); return [ p[0], p[1] - 15 ] },
	D3: t => { const p = drone( 2, t ); return [ p[0], p[1] - 15 ] },
	D4: t => { const p = drone( 3, t ); return [ p[0], p[1] - 15 ] },
	T1: () => polar( -14, 514 ),
	R1: () => polar( -14, 452 ),
	RE: () => polar( -1, 452 ),
	R2: () => polar( 14, 452 ),
	T2: () => polar( 14, 514 ),
	CA: () => polar( -28, coast( -28 ) - 3 ),
	CB: () => polar( 28, coast( 28 ) - 3 ),
	CA2: () => polar( -30, coast( -30 ) - 3 ),
	CB2: () => polar( 30, coast( 30 ) - 3 ),
}
const meshPos = ( n, t ) => n === 'A' ? [ 150, 268 ] : n === 'B' ? [ 650, 268 ] : drone( +n[1] - 1, t )

const BLOCK = 36
const SUB_ON = 37.3
const CUT = 46.2
const RADIO_A = [ [ 29.2, 33.6 ], [ 34.6, 41.4 ], [ 42.4, CUT ] ]
const RADIO_B = [ [ 29.2, 29.9 ], [ 31.2, CUT ] ]
const CABLE_1 = [ [ 29.2, 30.8 ], [ 32, BLOCK ] ]
const CABLE_2 = [ [ 29.2, BLOCK ] ]
const SUB = [ [ SUB_ON, 38.8 ], [ 39.6, CUT ] ]
const WIRE = [ [ 28.6, CUT ] ]
const SUB_LINE = [ NODES.R1(), ...arc( -14, 14, 405 ), NODES.R2() ]
const wavy = ( a, b, r, ph ) => {
	const line = []
	for( let phi = a; phi <= b + 1e-9; phi += .5 ) line.push( polar( phi, r + 9 * Math.sin( phi * .5 + ph ) ) )
	return line
}
const SEA_1 = [ NODES.CA(), ...wavy( -26, 26, 362, 0 ), NODES.CB() ]
const SEA_2 = [ NODES.CA2(), ...wavy( -26, 26, 340, 2 ), NODES.CB2() ]
const SHORE = 47.8, SAIL = 49.6

const EDGES = {}
const edge = ( a, b, up, dur, path = t => [ NODES[a]( t ), NODES[b]( t ) ] ) => EDGES[ a + '-' + b ] = { a, b, up, dur, path }
const contact = phi => t => t < 11.9 && Math.abs( satPhi( t ) - phi ) < 22
const mesh = ( a, b ) => t => t >= t0 && t <= t1 && dist( meshPos( a, t ), meshPos( b, t ) ) < R
edge( 'A', 'SAT', contact( PHI_A ), .8 )
edge( 'SAT', 'B', contact( PHI_B ), .8 )
for( const [ a, b ] of [ [ 'A', 'D1' ], [ 'D1', 'D2' ], [ 'D2', 'D3' ], [ 'D3', 'D4' ], [ 'D4', 'B' ] ] ) edge( a, b, mesh( a, b ), .6 )
edge( 'A', 'T1', inside( RADIO_A ), .6 )
edge( 'T1', 'R1', inside( WIRE ), .4 )
const CABLE_1_LINE = arc( -14, -1, 452 ), CABLE_2_LINE = arc( -1, 14, 452 )
edge( 'R1', 'RE', inside( CABLE_1 ), length( CABLE_1_LINE ) / 130, () => CABLE_1_LINE )
edge( 'RE', 'R2', inside( CABLE_2 ), length( CABLE_2_LINE ) / 130, () => CABLE_2_LINE )
edge( 'R1', 'R2', inside( SUB ), length( SUB_LINE ) / 130, () => SUB_LINE )
edge( 'R2', 'T2', inside( WIRE ), .4 )
edge( 'T2', 'B', inside( RADIO_B ), .6 )
const after = from => t => t >= from
edge( 'A', 'CA', after( SHORE ), 1.2 )
edge( 'A', 'CA2', after( SHORE ), 1.2 )
edge( 'CB', 'B', after( SHORE ), 1.2 )
edge( 'CB2', 'B', after( SHORE ), 1.2 )
edge( 'CA', 'CB', after( SAIL ), 5.5, () => SEA_1 )
edge( 'CA2', 'CB2', after( SAIL ), 5.5, () => SEA_2 )

const find = ( a, b ) => EDGES[ a + '-' + b ] ? [ EDGES[ a + '-' + b ], false ] : [ EDGES[ b + '-' + a ], true ]

function sim( route, depart ) {
	const segs = []
	let t = depart
	for( let i = 0; i < route.length - 1; ++i ) {
		const [ e, back ] = find( route[i], route[ i + 1 ] )
		let w = t
		while( !e.up( w ) ) {
			w = +( w + .05 ).toFixed( 3 )
			if( w > T ) throw new Error( `stuck ${ route } at ${ route[i] }` )
		}
		if( w > t ) segs.push( { wait: route[i], t0: t, t1: w } )
		segs.push( { e, back, from: route[i], to: route[ i + 1 ], t0: w, t1: w + e.dur } )
		t = w + e.dur
	}
	return { segs, arrive: t }
}

const CYAN = '#2dd4bf', ORANGE = '#fb923c'
const PACKETS = [
	{ color: CYAN, route: [ 'A', 'SAT', 'B' ], appear: .2, enc: .4, depart: 1 },
	{ color: ORANGE, route: [ 'B', 'SAT', 'A' ], appear: 3.2, enc: 3.4, depart: 4.2 },
	{ color: CYAN, route: [ 'A', 'D1', 'D2', 'D3', 'D4', 'B' ], appear: 14.3, enc: 14.5, depart: 15.2 },
	{ color: ORANGE, route: [ 'B', 'D4', 'D3', 'D2', 'D1', 'A' ], appear: 14.3, enc: 14.5, depart: 15.2 },
	{ color: CYAN, route: [ 'A', 'T1', 'R1', 'RE', 'R2', 'T2', 'B' ], appear: 29, enc: 29.2, depart: 30, off: [ 0, -6 ] },
	{ color: ORANGE, route: [ 'B', 'T2', 'R2', 'RE', 'R1', 'T1', 'A' ], appear: 29, enc: 29.2, depart: 30, off: [ 0, 6 ] },
	{ color: CYAN, route: [ 'A', 'T1', 'R1', 'R2', 'T2', 'B' ], appear: 37, enc: 37.2, depart: 38, off: [ 0, -6 ] },
	{ color: ORANGE, route: [ 'B', 'T2', 'R2', 'R1', 'T1', 'A' ], appear: 37, enc: 37.2, depart: 38, off: [ 0, 6 ] },
	{ color: CYAN, route: [ 'A', 'CA', 'CB', 'B' ], appear: 47, enc: 47.2, depart: 48.2, usb: true },
	{ color: ORANGE, route: [ 'B', 'CB2', 'CA2', 'A' ], appear: 47, enc: 47.2, depart: 48.2, usb: true },
]
for( const p of PACKETS ) {
	Object.assign( p, sim( p.route, p.depart ) )
	p.dec = p.arrive + .1
	p.hide = p.dec + 1.1
	console.error( p.color, p.route.join( '>' ), 'arrive', p.arrive.toFixed( 2 ) )
}

function packetPos( p, t ) {
	const off = p.off ?? [ 0, 0 ]
	const add = q => [ q[0] + off[0], q[1] + off[1] ]
	if( t <= p.depart ) return add( NODES[ p.route[0] ]( t ) )
	for( const s of p.segs ) {
		if( t < s.t0 || t >= s.t1 ) continue
		if( s.wait ) return add( NODES[ s.wait ]( t ) )
		const line = s.e.path( t )
		return add( along( s.back ? [ ...line ].reverse() : line, ( t - s.t0 ) / ( s.t1 - s.t0 ) ) )
	}
	return add( NODES[ p.route.at( -1 ) ]( t ) )
}

const PULSES = [ [], [], [], [] ]
for( const p of PACKETS.slice( 4 ) ) {
	let prev = null
	for( let t = p.depart; t <= p.arrive; t = +( t + .05 ).toFixed( 3 ) ) {
		const q = packetPos( p, t )
		if( !onGround( q ) ) continue
		const c = country( q )
		if( prev !== null && c !== prev ) for( let b = Math.min( c, prev ); b < Math.max( c, prev ); ++b ) PULSES[b].push( [ t - .05, t + .35 ] )
		prev = c
	}
}

const out = []
const o = s => out.push( s )

o( `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 800 450" width="800" height="450" font-family="system-ui, sans-serif">` )
o( `<style>
	.link { stroke-dasharray: 6 6; animation: flow .6s linear infinite }
	.pkt { filter: drop-shadow( 0 0 4px currentColor ) }
	.star { animation: twinkle 3s ease-in-out infinite alternate }
	.star:nth-child(2n) { animation-duration: 4.3s }
	.star:nth-child(3n) { animation-duration: 2.2s }
	.spin { animation: spin .7s linear infinite; transform-box: fill-box; transform-origin: center }
	@keyframes flow { to { stroke-dashoffset: -12 } }
	@keyframes twinkle { from { opacity: .2 } to { opacity: 1 } }
	@keyframes spin { to { transform: rotate( 360deg ) } }
</style>` )

o( `<defs>
	<radialGradient id="ocean" cx="50%" cy="30%" r="70%">
		<stop offset="0" stop-color="#1d4ed8"/>
		<stop offset="1" stop-color="#0b2a6b"/>
	</radialGradient>
	<g id="pkt" class="pkt">
		<path d="M-3.5 -5 v-3 a3.5 3.5 0 0 1 7 0 v3" fill="none" stroke="currentColor" stroke-width="1.8"/>
		<rect x="-7" y="-5" width="14" height="11" rx="2" fill="currentColor"/>
		<circle r="1.6" cy=".5" fill="#0b1020"/>
	</g>
	<g id="sat">
		<rect x="-36" y="-5" width="22" height="10" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1"/>
		<rect x="14" y="-5" width="22" height="10" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1"/>
		<line x1="-14" x2="14" stroke="#e0f2fe" stroke-width="2"/>
		<rect x="-9" y="-8" width="18" height="16" rx="2" fill="#e5e7eb"/>
		<line y1="8" y2="16" stroke="#e5e7eb" stroke-width="2"/>
		<circle cy="17" r="3" fill="#e5e7eb"/>
	</g>
	<g id="drone" stroke="#e5e7eb" stroke-width="2">
		<line x1="-11" y1="-5" x2="11" y2="5"/>
		<line x1="-11" y1="5" x2="11" y2="-5"/>
		<ellipse cx="-11" cy="-6" rx="7" ry="1.5" fill="#94a3b8" stroke="none"/>
		<ellipse cx="11" cy="-6" rx="7" ry="1.5" fill="#94a3b8" stroke="none"/>
		<ellipse cx="-11" cy="4" rx="7" ry="1.5" fill="#94a3b8" stroke="none"/>
		<ellipse cx="11" cy="4" rx="7" ry="1.5" fill="#94a3b8" stroke="none"/>
		<circle r="4.5" fill="#475569"/>
	</g>
	<g id="tower" stroke="#cbd5e1" stroke-width="2" fill="none">
		<path d="M-7 0 L0 -30 L7 0 M-4 -12 h8"/>
		<circle cy="-30" r="3" fill="#facc15" stroke="none"/>
	</g>
	<g id="router">
		<rect x="-6" y="-4" width="12" height="8" rx="2" fill="#0f172a" stroke="#86efac" stroke-width="1.2"/>
		<circle cx="-2.5" r="1" fill="#4ade80"/>
		<circle cx="1" r="1" fill="#4ade80"/>
	</g>
	<g id="usb" class="pkt">
		<rect x="4" y="-3" width="6" height="6" rx="1" fill="#cbd5e1"/>
		<rect x="-10" y="-5" width="15" height="10" rx="2" fill="currentColor"/>
		<path d="M-5.5 -1 v-1.5 a2 2 0 0 1 4 0 v1.5" fill="none" stroke="#0b1020" stroke-width="1.2"/>
		<rect x="-6.5" y="-1" width="6" height="4" rx=".8" fill="#0b1020"/>
	</g>
	<g id="dolphin" fill="#93c5fd" stroke="#1e3a8a" stroke-width=".8">
		<path d="M-19 1 L-27 -6 L-24 1 L-27 8 Z"/>
		<path d="M-3 -7 L1 -14 L5 -7 Z"/>
		<path d="M-20 1 C-12 -9 8 -10 17 -2 L23 0 L17 2 C8 7 -8 8 -20 1 Z"/>
		<circle cx="13" cy="-2" r="1.2" fill="#0b1020" stroke="none"/>
	</g>
</defs>` )

o( `<rect width="800" height="450" fill="#05070f"/>` )
o( `<g fill="#fff">` )
for( const [ x, y, r ] of [ [ 40, 60, 1 ], [ 120, 150, 1.2 ], [ 210, 30, 1 ], [ 300, 190, .8 ], [ 460, 20, 1.1 ], [ 560, 90, .9 ], [ 640, 40, 1.3 ], [ 720, 140, 1 ], [ 770, 70, .8 ], [ 90, 230, .9 ], [ 700, 220, 1 ] ] ) o( `\t<circle class="star" cx="${ x }" cy="${ y }" r="${ r }"/>` )
o( `</g>` )

o( `<g opacity="0">${ show( [ [ 14, 28.4 ] ] ) }` )
for( let i = 0; i < 4; ++i ) o( `\t<use href="#drone" xlink:href="#drone">${ animT( 'translate', sample( t => pt( drone( i, t ) ), 14, 28.4 ) ) }</use>` )
o( `</g>` )

o( `<g>${ show( [ [ 0, 12 ] ] ) }${ animT( 'rotate', [ [ 0, '-58 400 700' ], [ 8, '58 400 700' ], [ 8, '-58 400 700' ], [ 12, '0 400 700' ] ] ) }` )
o( `\t<use href="#sat" xlink:href="#sat" x="400" y="${ C[1] - RS }"/>` )
o( `</g>` )

o( `<circle cx="400" cy="700" r="488" fill="none" stroke="#60a5fa" stroke-opacity=".25" stroke-width="10"/>` )
o( `<circle cx="400" cy="700" r="480" fill="url(#ocean)"/>` )

const LANDS = [ '#3f6212', '#a16207', '#7c2d12', '#0e7490', '#4d7c0f' ]
const borders = BORDERS.map( ( _, i ) => borderLine( i ) )
for( let c = 0; c < 5; ++c ) {
	const left = c === 0 ? [ polar( -50, 480 ) ] : borders[ c - 1 ]
	const right = c === 4 ? [ polar( 50, 480 ) ] : borders[c]
	const phiL = toPolar( left[0] )[0], phiR = toPolar( right[0] )[0]
	const phiLb = toPolar( left.at( -1 ) )[0], phiRb = toPolar( right.at( -1 ) )[0]
	const top = arc( phiL, phiR, 480 )
	const bottom = []
	for( let phi = phiRb; phi >= phiLb; phi -= .5 ) bottom.push( polar( phi, coast( phi ) ) )
	o( `<polygon fill="${ LANDS[c] }" fill-opacity=".85" points="${ pts( [ ...top, ...right, ...bottom, ...[ ...left ].reverse() ] ) }"/>` )
}
o( `<g fill="none" stroke="#fef3c7" stroke-dasharray="4 3" stroke-opacity=".85">` )
borders.forEach( ( line, i ) => {
	const on = inside( PULSES[i] )
	o( `\t<polyline stroke-width="1.5" points="${ pts( line ) }">${ state( 'stroke-width', on, v => v ? 4 : 1.5 ) }${ state( 'stroke', on, v => v ? '#fde047' : '#fef3c7' ) }</polyline>` )
} )
o( `</g>` )

const cableState = ( wins, from, blocked = Infinity ) => t => t < from ? 'off' : t >= CUT ? 'cut' : t >= blocked ? 'block' : inside( wins )( t ) ? 'up' : 'down'
const COLORS = { off: '#4ade80', up: '#4ade80', down: '#64748b', block: '#ef4444', cut: '#ef4444' }
const DASH = { down: '3 5', cut: '2 7' }
const cable = ( line, fn, width = 3 ) => o( `<polyline fill="none" stroke-width="${ width }" stroke-linejoin="round" points="${ pts( line ) }" opacity="0">${ state( 'opacity', fn, v => v === 'off' ? 0 : v === 'down' || v === 'cut' ? .6 : 1 ) }${ state( 'stroke', fn, v => COLORS[v] ) }${ state( 'stroke-dasharray', fn, v => DASH[v] ?? 'none' ) }</polyline>` )

const subFn = t => t < 36.5 ? 'off' : t < SUB_ON ? ( Math.floor( t * 6 ) % 2 ? 'up' : 'off' ) : t >= CUT ? 'cut' : inside( SUB )( t ) ? 'up' : 'down'
cable( SUB_LINE, subFn )
cable( [ polar( -14, 480 ), NODES.R1() ], cableState( WIRE, 28.6 ) )
cable( [ NODES.R2(), polar( 14, 480 ) ], cableState( WIRE, 28.6 ) )
cable( CABLE_1_LINE, cableState( CABLE_1, 28.6, BLOCK ) )
cable( CABLE_2_LINE, cableState( CABLE_2, 28.6, BLOCK ) )
for( const [ phi, r ] of [ [ -14, 466 ], [ -8, 452 ], [ 0, 405 ], [ 8, 452 ], [ 14, 466 ] ] ) {
	const [ x, y ] = polar( phi, r )
	o( `<text x="${ rnd( x ) }" y="${ rnd( y + 6 ) }" font-size="16" fill="#fecaca" text-anchor="middle" opacity="0">✂${ show( [ [ CUT, T ] ] ) }</text>` )
}
o( `<g opacity="0">${ show( [ [ 28.6, T ] ] ) }` )
for( const n of [ 'R1', 'RE', 'R2' ] ) o( `\t<use href="#router" xlink:href="#router" transform="translate(${ pt( NODES[n]() ) })"/>` )
o( `\t<line x1="${ rnd( polar( -4, 484 )[0] ) }" y1="${ rnd( polar( -4, 484 )[1] ) }" x2="${ rnd( NODES.RE()[0] ) }" y2="${ rnd( NODES.RE()[1] - 4 ) }" stroke="#fca5a5" stroke-width="1.5" stroke-dasharray="2 3"/>` )
o( `\t<text x="${ rnd( polar( 6, 452 )[0] ) }" y="${ rnd( polar( 6, 452 )[1] + 14 ) }" font-size="10" fill="#bbf7d0" text-anchor="middle">интернет</text>` )
o( `</g>` )
o( `<text x="400" y="${ rnd( C[1] - 405 + 15 ) }" font-size="10" fill="#bbf7d0" text-anchor="middle" opacity="0">подводный кабель${ show( [ [ 36.5, T ] ] ) }</text>` )

o( `<g opacity="0">${ show( [ [ 27.5, T ] ] ) }` )
for( const phi of [ -14, 14 ] ) o( `\t<use href="#tower" xlink:href="#tower" transform="translate(${ pt( polar( phi, 480 ) ) }) rotate(${ phi })"/>` )
o( `</g>` )

const flash = ( color, decs ) => state( 'fill', inside( decs.map( d => [ d, d + .9 ] ) ), v => v ? color : '#1e293b' )
const phone = ( phi, name, color, decs ) => o( `<g transform="translate(${ pt( polar( phi, 480 ) ) }) rotate(${ phi })">
	<rect x="-8" y="-29" width="16" height="29" rx="3" fill="#0f172a" stroke="#94a3b8" stroke-width="1.5"/>
	<rect x="-6" y="-26" width="12" height="20" rx="1" fill="#1e293b">${ flash( color, decs ) }</rect>
	<circle cy="-3" r="1.2" fill="#94a3b8"/>
	<text y="14" font-size="12" fill="#f1f5f9" text-anchor="middle">${ name }</text>
</g>` )
phone( PHI_A, 'Алиса', ORANGE, PACKETS.filter( p => p.color === ORANGE ).map( p => p.dec ) )
phone( PHI_B, 'Боб', CYAN, PACKETS.filter( p => p.color === CYAN ).map( p => p.dec ) )

o( `<g transform="translate(${ pt( polar( -4, 480 ) ) }) rotate(-4)">
	<path d="M-8 0 L-6 -18 L6 -18 L8 0 Z" fill="#111827" stroke="#475569"/>
	<circle cy="-23" r="5" fill="#f1c27d"/>
	<rect x="-4" y="-25" width="8" height="2" fill="#000"/>
	<rect x="-9" y="-29" width="18" height="2" fill="#111827"/>
	<rect x="-5" y="-34" width="10" height="5" fill="#111827"/>
	<text y="-40" font-size="11" fill="#fca5a5" text-anchor="middle">Ева</text>
</g>` )
const LAUNCHER = polar( 2.5, 480 )
o( `<rect x="-6" y="-9" width="12" height="9" fill="#475569" transform="translate(${ pt( LAUNCHER ) }) rotate(2.5)"/>` )

const windows = ( fn, from, to ) => {
	const wins = []
	let start = null
	for( let t = from; t <= to + 1e-9; t = +( t + .05 ).toFixed( 3 ) ) {
		if( fn( t ) && start === null ) start = t
		if( !fn( t ) && start !== null ) { wins.push( [ start, t ] ); start = null }
	}
	if( start !== null ) wins.push( [ start, to ] )
	return wins
}

for( const [ phi, e ] of [ [ PHI_A, EDGES[ 'A-SAT' ] ], [ PHI_B, EDGES[ 'SAT-B' ] ] ] ) {
	const from = polar( phi, 506 )
	o( `<line class="link" x1="${ rnd( from[0] ) }" y1="${ rnd( from[1] ) }" stroke="#a5b4fc" stroke-width="2" opacity="0">` )
	o( '\t' + anim( 'x2', sample( t => rnd( satPos( t )[0] ), 0, 12 ) ) )
	o( '\t' + anim( 'y2', sample( t => rnd( satPos( t )[1] + 14 ), 0, 12 ) ) )
	o( '\t' + show( windows( e.up, 0, 12 ) ) )
	o( `</line>` )
}

o( `<g stroke="#4ade80" stroke-width="2.5" class="link">` )
for( const [ a, b ] of [ [ 'A', 'D1' ], [ 'D1', 'D2' ], [ 'D2', 'D3' ], [ 'D3', 'D4' ], [ 'D4', 'B' ] ] ) {
	const end = n => t => n === 'A' ? polar( PHI_A, 500 ) : n === 'B' ? polar( PHI_B, 500 ) : drone( +n[1] - 1, t )
	o( `\t<line opacity="0">` )
	o( '\t\t' + anim( 'x1', sample( t => rnd( end( a )( t )[0] ), t0, t1 ) ) )
	o( '\t\t' + anim( 'y1', sample( t => rnd( end( a )( t )[1] ), t0, t1 ) ) )
	o( '\t\t' + anim( 'x2', sample( t => rnd( end( b )( t )[0] ), t0, t1 ) ) )
	o( '\t\t' + anim( 'y2', sample( t => rnd( end( b )( t )[1] ), t0, t1 ) ) )
	o( '\t\t' + state( 'opacity', find( a, b )[0].up, v => v ? 1 : 0 ) )
	o( `\t</line>` )
}
o( `</g>` )

const radioFn = wins => t => t < 28.6 || t >= CUT ? 0 : t < 29.2 ? Math.floor( t * 8 ) % 2 : inside( wins )( t ) ? 1 : .12
o( `<g stroke="#facc15" stroke-width="2" class="link">` )
o( `\t<line x1="${ pt( polar( PHI_A, 506 ) ).replace( ' ', '" y1="' ) }" x2="${ pt( polar( -14, 512 ) ).replace( ' ', '" y2="' ) }" opacity="0">${ state( 'opacity', radioFn( RADIO_A ) ) }</line>` )
o( `\t<line x1="${ pt( polar( 14, 512 ) ).replace( ' ', '" y1="' ) }" x2="${ pt( polar( PHI_B, 506 ) ).replace( ' ', '" y2="' ) }" opacity="0">${ state( 'opacity', radioFn( RADIO_B ) ) }</line>` )
o( `</g>` )

const HIT = satPos( 12 )
const missile = t => lerp( LAUNCHER, HIT, Math.max( 0, Math.min( 1, ( t - 11 ) ) ) ** 1.6 )
o( `<line x1="${ rnd( LAUNCHER[0] ) }" y1="${ rnd( LAUNCHER[1] - 9 ) }" stroke="#94a3b8" stroke-width="3" stroke-linecap="round" opacity="0">` )
o( '\t' + anim( 'x2', sample( t => rnd( missile( t )[0] ), 11, 12 ) ) )
o( '\t' + anim( 'y2', sample( t => rnd( missile( t )[1] ), 11, 12 ) ) )
o( '\t' + anim( 'opacity', [ [ 11, 0 ], [ 11, .6 ], [ 12, .6 ], [ 13, 0 ] ] ) )
o( `</line>` )
o( `<g opacity="0">${ animT( 'translate', sample( t => pt( missile( t ) ), 11, 12 ) ) }${ show( [ [ 11, 12 ] ] ) }
	<path d="M-3 8 L0 18 L3 8 Z" fill="#f97316"/>
	<path d="M0 -12 L4 -3 L4 8 L-4 8 L-4 -3 Z" fill="#e5e7eb"/>
</g>` )
for( const [ color, r, d ] of [ [ '#facc15', 55, 1.6 ], [ '#f97316', 38, 1.2 ], [ '#ffffff', 18, .5 ] ] ) {
	o( `<circle cx="${ rnd( HIT[0] ) }" cy="${ rnd( HIT[1] ) }" r="0" fill="${ color }" opacity="0">${ anim( 'r', [ [ 12, 0 ], [ 12 + d, r ] ] ) }${ anim( 'opacity', [ [ 12, 0 ], [ 12, 1 ], [ 12 + d, 0 ] ] ) }</circle>` )
}
const DEBRIS = [ '#facc15', '#f97316', '#ef4444', '#e5e7eb', '#38bdf8', '#94a3b8' ]
for( let i = 0; i < 24; ++i ) {
	const a = random() * 2 * Math.PI, v = 40 + random() * 110, life = 1.4 + random() * 1.4
	const w = 2 + random() * 6, h = 2 + random() * 3, color = DEBRIS[ i % DEBRIS.length ]
	const pos = t => { const s = Math.max( 0, t - 12 ); return [ HIT[0] + Math.cos( a ) * v * s, HIT[1] + Math.sin( a ) * v * s + 45 * s * s ] }
	o( `<g opacity="0">${ animT( 'translate', sample( t => pt( pos( t ) ), 12, 12 + life ) ) }${ anim( 'opacity', [ [ 12, 0 ], [ 12, 1 ], [ 12 + life, 0 ] ] ) }<rect class="spin" x="${ rnd( -w / 2 ) }" y="${ rnd( -h / 2 ) }" width="${ rnd( w ) }" height="${ rnd( h ) }" fill="${ color }"/></g>` )
}

const EVE = polar( -4, 470 )
o( `<g fill="none" stroke="#ef4444" stroke-width="2">` )
for( const s of [ 26, 26.6 ] ) o( `\t<circle cx="${ rnd( EVE[0] ) }" cy="${ rnd( EVE[1] - 20 ) }" r="0" opacity="0">${ anim( 'r', [ [ s, 0 ], [ s + 1.5, 260 ] ] ) }${ anim( 'opacity', [ [ s, 0 ], [ s, .9 ], [ s + 1.5, 0 ] ] ) }</circle>` )
o( `</g>` )
o( `<text x="${ rnd( EVE[0] ) }" y="150" font-size="12" font-weight="bold" fill="#ef4444" text-anchor="middle" opacity="0">РЭБ${ show( [ [ 26, 28 ] ] ) }</text>` )

const atEve = PACKETS.flatMap( p => p.segs.filter( s => s.to === 'RE' ).map( s => s.t1 ) )
const spy0 = Math.min( ...atEve ) - .1, spy1 = Math.max( ...atEve ) + 2.2
const GARBAGE = [ 'x9#Qf$@!', 'Ж7%kq@!¿', 'ü3F~z^%*', 'ß#9qΩ%r', 'q#Ψ7]x{' ]
o( `<g opacity="0">${ show( [ [ spy0, spy1 ] ] ) }
	<rect x="282" y="122" width="150" height="30" rx="7" fill="#1f2937" stroke="#fca5a5"/>
	<path d="M352 152 l6 9 l6 -9" fill="#1f2937" stroke="#fca5a5"/>
	<rect x="352" y="150" width="13" height="3" fill="#1f2937"/>
	<use href="#pkt" xlink:href="#pkt" x="298" y="139" color="#94a3b8"/>
	<text x="314" y="142" font-size="12">🔑→</text>` )
for( let t = spy0 + .2, i = 0; t < spy1 - .8; t += .3, ++i ) o( `\t<text x="345" y="142" font-size="12" fill="#fca5a5" opacity="0">${ GARBAGE[ i % GARBAGE.length ] }${ show( [ [ t, Math.min( t + .3, spy1 - .8 ) ] ] ) }</text>` )
o( `\t<text x="345" y="142" font-size="12" fill="#fca5a5" opacity="0">🤬 мусор${ show( [ [ spy1 - .8, spy1 ] ] ) }</text>` )
o( `</g>` )

const RE = NODES.RE()
o( `<g opacity="0" stroke="#ef4444" stroke-width="4" stroke-linecap="round">${ show( [ [ BLOCK, T ] ] ) }
	<line x1="${ rnd( RE[0] - 9 ) }" y1="${ rnd( RE[1] - 9 ) }" x2="${ rnd( RE[0] + 9 ) }" y2="${ rnd( RE[1] + 9 ) }"/>
	<line x1="${ rnd( RE[0] + 9 ) }" y1="${ rnd( RE[1] - 9 ) }" x2="${ rnd( RE[0] - 9 ) }" y2="${ rnd( RE[1] + 9 ) }"/>
	<text x="${ rnd( EVE[0] + 30 ) }" y="190" font-size="12" font-weight="bold" fill="#ef4444" stroke="none">БЛОК!</text>
</g>` )

for( const p of PACKETS.filter( p => p.usb ) ) {
	const s = p.segs.find( s => s.e?.a.startsWith( 'C' ) && s.e?.b.startsWith( 'C' ) )
	const face = toPolar( NODES[ s.to ]() )[0] > toPolar( NODES[ s.from ]() )[0] ? 1 : -1
	const below = q => [ q[0], q[1] + 12 ]
	const pick = below( NODES[ s.from ]() ), drop = below( NODES[ s.to ]() )
	const deep = q => polar( toPolar( q )[0] * .8, 335 )
	const pos = t => t < s.t0 - 1.4 ? deep( pick )
		: t < s.t0 ? lerp( deep( pick ), pick, ( t - s.t0 + 1.4 ) / 1.4 )
		: t < s.t1 ? below( packetPos( p, t ) )
		: t < s.t1 + .6 ? drop
		: lerp( drop, deep( drop ), Math.min( 1, ( t - s.t1 - .6 ) / 1.4 ) )
	const angle = t => {
		const a = pos( t ), b = pos( t + .1 )
		if( dist( a, b ) < .05 ) return 0
		return Math.max( -40, Math.min( 40, deg( Math.atan2( ( b[1] - a[1] ) * face, Math.abs( b[0] - a[0] ) ) ) ) )
	}
	const from = s.t0 - 1.4, to = s.t1 + 2
	o( `<g opacity="0">${ show( [ [ from, to ] ] ) }${ animT( 'translate', sample( t => pt( pos( t ) ), from, to ) ) }` )
	o( `\t<g>${ animT( 'rotate', sample( t => rnd( angle( t ) ), from, to ) ) }<use href="#dolphin" xlink:href="#dolphin" transform="scale(${ face } 1)"/></g>` )
	o( `</g>` )
}

for( const p of PACKETS ) {
	const plain = [ [ p.appear, p.enc + .25 ], [ p.dec + .25, p.hide ] ]
	const cipher = p.usb ? 'usb' : 'pkt'
	o( `<g opacity="0">${ show( [ [ p.appear, p.hide ] ] ) }${ animT( 'translate', sample( t => pt( packetPos( p, t ) ), p.appear, p.hide ) ) }` )
	o( `\t<g opacity="0">${ show( plain ) }
		<rect x="-9" y="-7" width="18" height="14" rx="2" fill="#f8fafc" stroke="${ p.color }" stroke-width="1.5"/>
		<path d="M-5 -3 h10 M-5 0 h10 M-5 3 h6" stroke="#64748b" stroke-width="1.2"/>
	</g>` )
	o( `\t<use href="#${ cipher }" xlink:href="#${ cipher }" color="${ p.color }" opacity="0">${ show( [ [ p.enc + .25, p.dec + .25 ] ] ) }</use>` )
	o( `\t<circle r="4" fill="none" stroke="#fde047" stroke-width="2" opacity="0">${ anim( 'r', [ [ p.enc, 4 ], [ p.enc + .5, 18 ], [ p.dec, 4 ], [ p.dec + .5, 18 ] ] ) }${ anim( 'opacity', [ [ p.enc, 0 ], [ p.enc, 1 ], [ p.enc + .5, 0 ], [ p.dec, 0 ], [ p.dec, 1 ], [ p.dec + .5, 0 ] ] ) }</circle>` )
	o( `\t<text y="-14" font-size="9" fill="#fde047" text-anchor="middle" opacity="0">${ p.usb ? 'шифрует на флешку' : 'шифрует' }${ show( [ [ p.enc, p.enc + ( p.usb ? 1.2 : .8 ) ] ] ) }</text>` )
	o( `\t<text y="-14" font-size="9" fill="#fde047" text-anchor="middle" opacity="0">расшифровал${ show( [ [ p.dec, p.dec + 1 ] ] ) }</text>` )
	o( `</g>` )
}

o( `<g font-size="15" fill="#f1f5f9" text-anchor="middle">` )
for( const [ text, a, b ] of [
	[ 'I. Прямой связи нет. Спутник забирает шифрованные пакеты и везёт на борту', 0, 13.5 ],
	[ 'II. Спутник сбит. Взлетает рой дронов: меш рвётся, пакеты ждут на дронах', 13.5, 27.5 ],
	[ 'III. Радио к соседям, дальше интернет. Связь рвётся, Ева видит только мусор', 27.5, 45.6 ],
	[ 'IV. Все кабели перерезаны. Шифрованная флешка плывёт с дельфинами', 45.6, T ],
] ) o( `\t<text x="400" y="436" opacity="0">${ text }${ show( [ [ a, b ] ] ) }</text>` )
o( `</g>` )

o( `</svg>` )

fs.writeFileSync( new URL( './hyperwar.svg', import.meta.url ), out.join( '\n' ) + '\n' )
