window.__ModuleLoader__.load({
  id: '@nickiilord/dsh-quick-chat',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-quick-chat'
    const STANDARD_PRESET = 'standard'
    const dictionaries = {
      zh: {
        'entry.label': '快速对话',
        'entry.opening': '正在打开…',
        'entry.description': '以标准模式开始一个隔离的新对话',
        'entry.error': '无法打开快速对话：{error}',
        'workspace.title': '快速对话',
      },
      en: {
        'entry.label': 'Quick chat',
        'entry.opening': 'Opening…',
        'entry.description': 'Start a new isolated conversation in Standard mode',
        'entry.error': 'Could not open Quick chat: {error}',
        'workspace.title': 'Quick chat',
      },
    }

    function formatWorkspaceTitle(t, now = new Date()) {
      const pad = (value) => String(value).padStart(2, '0')
      return `${t('workspace.title')} · ${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
    }

    const icon = (size) => h('svg', {
      viewBox: '0 0 36 36',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
      style: { display: 'block', flex: 'none' },
    },
      h('path', { d: 'M8 11.5A4.5 4.5 0 0 1 12.5 7h11A4.5 4.5 0 0 1 28 11.5v7a4.5 4.5 0 0 1-4.5 4.5H17l-5.5 5v-5.5A3.5 3.5 0 0 1 8 19V11.5Z' }),
      h('path', { d: 'M18 12v6M15 15h6' }),
    )

    const css = `
      .dsh-quick-chat-foot { position: relative; display: flex; flex-direction: column; align-items: stretch; min-width: 0; }
      .dsh-quick-chat-button {
        display: flex; align-items: center; gap: 8px; box-sizing: border-box;
        width: 100%; min-height: 36px; padding: 0 10px; border: 0; border-radius: var(--dsw-radius-sm, 8px);
        background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px;
        line-height: 20px; text-align: left; cursor: pointer;
      }
      .dsh-quick-chat-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .dsh-quick-chat-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-quick-chat-button:disabled { cursor: default; opacity: .6; }
      .dsh-quick-chat-button[data-wide="false"] { width: 36px; justify-content: center; padding: 0; }
      .dsh-quick-chat-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .dsh-quick-chat-error {
        margin: 4px 0 0; padding: 6px 8px; border-radius: 8px;
        background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-state-error-primary);
        font-size: 12px; line-height: 1.5; overflow-wrap: anywhere;
      }
    `

    return {
      inject: ['slots', 'locale', 'workspaces', 'uiWorkspace'],
      apply(ctx) {
        const locale = ctx.get('locale')
        ctx.effect(() => locale.register(NS, dictionaries), 'dsh-quick-chat: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.pluginCss = 'dsh-quick-chat/ui'
          style.textContent = css
          document.head.appendChild(style)
          return () => style.remove()
        }, 'dsh-quick-chat: styles')

        function useT() {
          const revision = React.useCallback(() => locale.getSnapshot().revision, [locale])
          React.useSyncExternalStore(
            listener => locale.subscribe(listener),
            revision,
            revision,
          )
          return locale.bind(NS)
        }

        let opening
        async function openQuickChat() {
          if (opening) return opening
          opening = (async () => {
            const response = await fetch('api/dsh-quick-chat/prepare', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: '{}',
            })
            let body
            try { body = await response.json() } catch { body = undefined }
            if (!response.ok) {
              throw new Error(body?.error?.message || body?.error || `HTTP ${response.status}`)
            }
            if (!body || typeof body.path !== 'string') {
              throw new Error('Invalid response from the workspace route')
            }
            const workspaces = ctx.get('workspaces')
            const workspace = await workspaces.create({ path: body.path })
            try {
              await workspaces.rename(workspace.workspaceId, formatWorkspaceTitle(locale.bind(NS)))
            } catch {
              // A failed rename must not block opening the conversation.
            }
            await ctx.get('uiWorkspace').openWorkspace(workspace.workspaceId, undefined, {
              agentPreset: typeof body.preset === 'string' ? body.preset : STANDARD_PRESET,
            })
          })().finally(() => { opening = undefined })
          return opening
        }

        function QuickChatButton({ wide }) {
          const t = useT()
          const [busy, setBusy] = React.useState(false)
          const [error, setError] = React.useState(null)
          const active = React.useRef(true)
          React.useEffect(() => () => { active.current = false }, [])
          const label = busy ? t('entry.opening') : t('entry.label')

          const onClick = async () => {
            if (busy) return
            setBusy(true)
            setError(null)
            try {
              await openQuickChat()
            } catch (reason) {
              if (active.current) {
                const message = reason instanceof Error ? reason.message : String(reason)
                setError(t('entry.error', { error: message }))
              }
            } finally {
              if (active.current) setBusy(false)
            }
          }

          return h('div', { className: 'dsh-quick-chat-foot' },
            h('button', {
              type: 'button',
              className: 'dsh-quick-chat-button',
              'data-wide': wide ? 'true' : 'false',
              'data-dsh-quick-chat': 'entry',
              disabled: busy,
              title: t('entry.description'),
              'aria-label': label,
              'aria-busy': busy ? 'true' : 'false',
              onClick,
            },
            icon(wide ? 18 : 16),
            wide && h('span', { className: 'dsh-quick-chat-label' }, label)),
            error !== null && h('p', { className: 'dsh-quick-chat-error', role: 'alert' }, error),
          )
        }

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'dsh-quick-chat',
          order: 10,
          label: () => locale.bind(NS)('entry.label'),
        }, QuickChatButton))

        ctx.effect(() => () => {
          // Let a click that started before reload settle without updating UI.
          opening = undefined
        }, 'dsh-quick-chat: in-flight state')
      },
    }
  },
})
