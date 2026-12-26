/**
 * dsh-intent-refiner — browser half (v0.3.0, manual converter).
 *
 * One UI piece, registered at `conversation.input.dock`:
 *   - a small "改写" chip; click it to open a textarea.
 *   - type / paste what you want to say → "改写" → the bar turns it into a
 *     self-contained message an AI can act on; copy it and paste into chat
 *     yourself. Nothing is sent automatically and nothing is rewritten behind
 *     your back.
 *
 * Host half lives in `lib/index.js` and serves POST `/plugin/dsh-intent-refiner/refine`.
 * Theme colors use the host `--dsw-alias-*` tokens with light fallbacks.
 */

window.__ModuleLoader__.load({
	id: 'dsh-intent-refiner',
	factory(require) {
		const React = require('react')
		const h = React.createElement
		const { useState, useCallback, useRef } = React

		const ROUTE = '/plugin/dsh-intent-refiner/refine'

		const T = {
			chip: '改写',
			title: '把要说的话改清楚',
			placeholder: '把想说的话贴这儿，AI 看不懂的原话就行…',
			run: '改写',
			running: '改写中…',
			clear: '清空',
			close: '收起',
			copy: '复制',
			copied: '已复制，去对话框粘贴',
			empty: '先写点什么',
			failed: '没改成，原话还在。稍后再试一次。',
			resultLabel: '改写后（可直接粘贴发给 AI）',
		}

		const CSS = `
			.ir-root{--ir-primary:var(--dsw-alias-brand-primary,var(--dsw-alias-state-business-primary,#2563EB));
				--ir-primary-weak:var(--dsw-alias-bg-layer-2,#EFF4FF);
				--ir-border:var(--dsw-alias-border-l2,#E4E7EC);
				--ir-label:var(--dsw-alias-label-primary,#202124);
				--ir-label-2:var(--dsw-alias-label-secondary,#5F6368);
				--ir-label-3:var(--dsw-alias-label-tertiary,#9AA0A6);
				--ir-bg:var(--dsw-alias-bg-base,#FFFFFF);
				--ir-bg-1:var(--dsw-alias-bg-layer-1,#F7F8FA);
				color:var(--ir-label);font-family:inherit;}
			.ir-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
			.ir-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--ir-label-2);
				border:1px solid var(--ir-border);background:var(--ir-bg);padding:3px 10px;border-radius:999px;
				cursor:pointer;font-family:inherit;line-height:1.5;}
			.ir-chip:hover{border-color:var(--ir-primary);color:var(--ir-primary);}
			.ir-chip.on{background:var(--ir-primary-weak);border-color:var(--ir-primary);color:var(--ir-primary);}
			.ir-panel{margin-top:8px;border:1px solid var(--ir-border);border-radius:12px;background:var(--ir-bg);
				box-shadow:0 8px 22px rgba(37,99,235,.08);padding:10px 12px;text-align:left;
				display:flex;flex-direction:column;gap:8px;max-width:760px;}
			.ir-hd{font-size:12px;font-weight:600;color:var(--ir-label-2);}
			.ir-in{width:100%;box-sizing:border-box;min-height:64px;max-height:180px;resize:vertical;
				border:1px solid var(--ir-border);border-radius:8px;padding:8px 10px;font-family:inherit;
				font-size:13px;line-height:1.6;color:var(--ir-label);background:var(--ir-bg-1);outline:none;}
			.ir-in:focus{border-color:var(--ir-primary);background:var(--ir-bg);}
			.ir-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center;}
			.ir-act{border:1px solid var(--ir-border);background:var(--ir-bg);color:var(--ir-label-2);
				border-radius:8px;padding:5px 12px;font-size:12.5px;cursor:pointer;font-family:inherit;line-height:1.5;}
			.ir-act.main{background:var(--ir-primary);color:#fff;border-color:var(--ir-primary);font-weight:600;}
			.ir-act:disabled{opacity:.55;cursor:default;}
			.ir-out{background:var(--ir-primary-weak);border:1px solid var(--ir-border);border-radius:8px;
				padding:8px 10px;font-size:13px;line-height:1.65;color:var(--ir-label);
				white-space:pre-wrap;word-break:break-word;user-select:text;}
			.ir-lbl{font-size:11px;color:var(--ir-label-3);}
			.ir-err{font-size:12px;color:#b45309;}
		`

		function copyText(text) {
			if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
				return navigator.clipboard.writeText(text)
			}
			return Promise.reject(new Error('no clipboard'))
		}

		/** Compact dock: a chip that opens a paste-in / rewrite / copy panel. */
		function RefineDock() {
			const [open, setOpen] = useState(false)
			const [text, setText] = useState('')
			const [busy, setBusy] = useState(false)
			const [result, setResult] = useState('')
			const [err, setErr] = useState('')
			const [copied, setCopied] = useState(false)
			const outRef = useRef(null)

			const run = useCallback(() => {
				const t = text.trim()
				if (t === '') {
					setErr(T.empty)
					return
				}
				setBusy(true)
				setErr('')
				setCopied(false)
				setResult('')
				fetch(ROUTE, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ text: t }),
				})
					.then((r) => r.json())
					.then((d) => {
						if (d && typeof d.rewritten === 'string' && d.rewritten.trim() !== '') {
							setResult(d.rewritten)
						} else {
							setErr(T.failed)
						}
					})
					.catch(() => setErr(T.failed))
					.finally(() => setBusy(false))
			}, [text])

			const copy = useCallback(() => {
				if (!result) return
				copyText(result)
					.then(() => setCopied(true))
					.catch(() => {
						try {
							if (outRef.current && window.getSelection) {
								const range = document.createRange()
								range.selectNodeContents(outRef.current)
								const sel = window.getSelection()
								sel.removeAllRanges()
								sel.addRange(range)
								document.execCommand('copy')
								setCopied(true)
							}
						} catch (e) {
							setCopied(false)
						}
					})
			}, [result])

			return h('div', { className: 'ir-root' },
				h('style', null, CSS),
				h('div', { className: 'ir-bar' },
					h('button', {
						className: 'ir-chip' + (open ? ' on' : ''),
						type: 'button',
						'aria-expanded': open,
						onClick: () => setOpen((v) => !v),
					}, T.chip),
				),
				open
					? h('div', { className: 'ir-panel', role: 'dialog', 'aria-label': T.title },
						h('div', { className: 'ir-hd' }, T.title),
						h('textarea', {
							className: 'ir-in',
							value: text,
							placeholder: T.placeholder,
							onChange: (e) => setText(e.target.value),
						}),
						h('div', { className: 'ir-acts' },
							h('button', {
								className: 'ir-act main',
								type: 'button',
								disabled: busy,
								onClick: run,
							}, busy ? T.running : T.run),
							h('button', {
								className: 'ir-act',
								type: 'button',
								disabled: busy || text === '',
								onClick: () => { setText(''); setResult(''); setErr(''); setCopied(false) },
							}, T.clear),
							h('button', {
								className: 'ir-act',
								type: 'button',
								onClick: () => setOpen(false),
							}, T.close),
						),
						result
							? h('div', null,
								h('div', { className: 'ir-lbl' }, T.resultLabel),
								h('div', { className: 'ir-out', ref: outRef }, result),
								h('div', { className: 'ir-acts', style: { marginTop: 6 } },
									h('button', { className: 'ir-act main', type: 'button', onClick: copy }, T.copy),
									copied ? h('span', { className: 'ir-lbl' }, T.copied) : null,
								),
							)
							: null,
						err ? h('div', { className: 'ir-err' }, err) : null,
					)
					: null,
			)
		}

		return {
			inject: ['slots'],
			apply(ctx) {
				const slots = ctx && ctx.slots
				if (!slots || typeof slots.register !== 'function') return
				try {
					if (typeof slots.inject === 'function') {
						slots.inject('conversation.input.dock', () =>
							slots.register(
								{ name: 'conversation.input.dock', id: 'dsh-intent-refiner-dock', order: 100 },
								RefineDock,
							),
						)
					}
				} catch (err) {
					/* slot unavailable */
				}
			},
		}
	},
})
