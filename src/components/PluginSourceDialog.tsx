import { useCallback, useEffect, useState } from 'react'
import { Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { CustomPluginSource } from '@/types/ani'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

interface PluginSourceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}

function isHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname)
  } catch {
    return false
  }
}

export function PluginSourceDialog({ open, onOpenChange, onSaved }: PluginSourceDialogProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [official, setOfficial] = useState<CustomPluginSource>({
    name: '官方源',
    url: '',
    enabled: true,
  })
  const [customList, setCustomList] = useState<CustomPluginSource[]>([])

  // 新增/编辑子弹窗状态
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingIndex, setEditingIndex] = useState(-1)
  const [formName, setFormName] = useState('')
  const [formUrl, setFormUrl] = useState('')
  const [formEnabled, setFormEnabled] = useState(true)

  // 删除确认子弹窗状态
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.pluginSources()
      const data = res.data
      if (data?.official) {
        setOfficial(data.official)
      }
      setCustomList(
        Array.isArray(data?.custom)
          ? data.custom.map((item) => ({
              name: item.name || '',
              url: item.url || '',
              enabled: item.enabled !== false,
            }))
          : [],
      )
    } catch {
      // 错误提示由 api 层统一弹出
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setDirty(false)
      load()
    }
  }, [open, load])

  const handleOpenChange = (nextOpen: boolean) => {
    onOpenChange(nextOpen)
    if (!nextOpen && dirty) {
      setDirty(false)
      onSaved()
    }
  }

  const persist = async (nextList: CustomPluginSource[], successMsg: string) => {
    setSaving(true)
    try {
      const res = await api.savePluginSources(nextList)
      setCustomList(nextList)
      setDirty(true)
      toast.success(successMsg || res.message || '保存成功')
      return true
    } catch {
      return false
    } finally {
      setSaving(false)
    }
  }

  const openAdd = () => {
    setEditingIndex(-1)
    setFormName('')
    setFormUrl('')
    setFormEnabled(true)
    setEditorOpen(true)
  }

  const openEdit = (idx: number) => {
    const item = customList[idx]
    setEditingIndex(idx)
    setFormName(item.name)
    setFormUrl(item.url)
    setFormEnabled(item.enabled)
    setEditorOpen(true)
  }

  const submitEditor = async () => {
    const name = formName.trim()
    const url = formUrl.trim()
    if (!name) {
      toast.warning('源名称不能为空')
      return
    }
    if (!isHttpUrl(url)) {
      toast.warning('源地址必须为合法的 http/https 地址')
      return
    }
    const lowerUrl = url.toLowerCase()
    if (official.url && lowerUrl === official.url.trim().toLowerCase()) {
      toast.warning('第三方插件源不能与官方源地址重复')
      return
    }
    const duplicated = customList.some(
      (item, idx) => idx !== editingIndex && item.url.trim().toLowerCase() === lowerUrl,
    )
    if (duplicated) {
      toast.warning('该插件源地址已存在')
      return
    }

    const nextList = customList.map((item) => ({ ...item }))
    const record: CustomPluginSource = { name, url, enabled: formEnabled }
    if (editingIndex === -1) {
      nextList.push(record)
    } else {
      nextList[editingIndex] = record
    }

    const ok = await persist(nextList, editingIndex === -1 ? '已添加插件源' : '已更新插件源')
    if (ok) {
      setEditorOpen(false)
    }
  }

  const confirmDelete = async () => {
    if (deleteIndex === null) return
    const nextList = customList.filter((_, i) => i !== deleteIndex)
    const ok = await persist(nextList, '已删除插件源')
    if (ok) {
      setDeleteIndex(null)
    }
  }

  const deleteTarget = deleteIndex !== null ? customList[deleteIndex] : null

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-[600px]">
          <DialogHeader title="管理插件源" onClose={() => handleOpenChange(false)} />

          <div className="space-y-4 p-5">
            {/* 内置源 */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--prism-muted)]">内置源</div>
              <div className="rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface-2)]/70 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--prism-text)]">
                    {official.name}
                  </span>
                  <Badge variant="success">内置</Badge>
                </div>
                <div
                  title={official.url}
                  className="mt-1 truncate font-mono text-xs text-[var(--prism-muted)]"
                >
                  {official.url}
                </div>
              </div>
            </div>

            {/* 第三方自定义源 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--prism-muted)]">
                  第三方自定义源（{customList.length}）
                </span>
                <Button size="xs" variant="outline" disabled={saving} onClick={openAdd}>
                  <Plus className="h-3.5 w-3.5" />
                  添加源
                </Button>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--prism-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在加载插件源…
                </div>
              ) : customList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--prism-border)] py-6 text-center text-xs text-[var(--prism-muted)]">
                  暂未添加第三方插件源，点击右上角「添加源」即可添加。
                </div>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
                  {customList.map((item, idx) => (
                    <div
                      key={`${item.url}#${idx}`}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-xl border border-[var(--prism-border)] bg-[var(--prism-surface)] px-3.5 py-2.5 transition-opacity',
                        !item.enabled && 'opacity-65',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            title={item.name}
                            className="truncate text-sm font-semibold text-[var(--prism-text)]"
                          >
                            {item.name}
                          </span>
                          <Badge variant={item.enabled ? 'success' : 'muted'}>
                            {item.enabled ? '已启用' : '已禁用'}
                          </Badge>
                        </div>
                        <div
                          title={item.url}
                          className="mt-1 truncate font-mono text-xs text-[var(--prism-muted)]"
                        >
                          {item.url}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={saving}
                          aria-label="编辑插件源"
                          onClick={() => openEdit(idx)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          disabled={saving}
                          aria-label="删除插件源"
                          className="text-rose-400 hover:bg-rose-500/12 hover:text-rose-300"
                          onClick={() => setDeleteIndex(idx)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* 新增 / 编辑插件源弹窗 */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader
            title={editingIndex === -1 ? '添加插件源' : '编辑插件源'}
            onClose={() => setEditorOpen(false)}
          />
          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--prism-muted)]">源名称</label>
              <Input
                autoFocus
                maxLength={32}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitEditor()}
                placeholder="例如：社区插件源"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--prism-muted)]">源地址</label>
              <Input
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && submitEditor()}
                placeholder="https://example.com/plugins.json"
                className="font-mono"
              />
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-[var(--prism-text)]">启用该插件源</span>
              <Switch checked={formEnabled} onCheckedChange={setFormEnabled} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditorOpen(false)}>
              取消
            </Button>
            <Button size="sm" disabled={saving} onClick={submitEditor}>
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认弹窗 */}
      <Dialog open={deleteIndex !== null} onOpenChange={(v) => !v && setDeleteIndex(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader title="删除插件源" onClose={() => setDeleteIndex(null)} />
          <div className="p-5 text-xs leading-relaxed text-[var(--prism-muted)]">
            确定删除第三方插件源「
            <span className="font-medium text-[var(--prism-text)]">{deleteTarget?.name}</span>
            」吗？
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleteIndex(null)}>
              取消
            </Button>
            <Button variant="danger" size="sm" disabled={saving} onClick={confirmDelete}>
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
