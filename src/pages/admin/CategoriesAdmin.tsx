import { useState } from "react";
import { Plus, Pencil, Trash2, Loader2, FolderTree } from "lucide-react";
import { useCatalogStore } from "../../store/catalogStore";
import { useToastStore } from "../../store/toastStore";
import Modal from "../../components/ui/Modal";
import Toggle from "../../components/ui/Toggle";
import MediaPickerModal from "../../components/admin/MediaPickerModal";
import ProductImage from "../../components/customer/ProductImage";
import type { Category } from "../../data/types";

const blank: Category = { id: "", name: "", slug: "", description: "", icon: "", sortOrder: 0, seoTitle: "", seoDescription: "", active: true };

function renderCategoryIcon(icon: string, label: string) {
  if (icon && /^https?:\/\//i.test(icon)) {
    return (
      <div className="w-10 h-10 rounded overflow-hidden bg-neutral-100 flex items-center justify-center">
        <ProductImage src={icon} alt={`${label} icon`} className="w-full h-full object-cover" />
      </div>
    );
  }
  // If it's a short emoji or 1-2 char label, show large; otherwise show a small truncated label
  if (icon && icon.length <= 2) return <span className="text-2xl">{icon}</span>;
  return <span className="text-sm text-neutral-700 truncate max-w-[9rem]">{icon || "👟"}</span>;
}

export default function CategoriesAdmin() {
  const { categories, upsertCategory, deleteCategory, products, loading, loaded } = useCatalogStore();
  const showToast = useToastStore((s) => s.show);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Category>(blank);
  const [mediaOpen, setMediaOpen] = useState(false);

  function openNew() { setForm({ ...blank, id: `cat-${Date.now()}` }); setOpen(true); }
  function openEdit(c: Category) { setForm(c); setOpen(true); }
  async function save() {
    if (!form.name) { showToast("Category name required", "error"); return; }
    try {
      await upsertCategory({ ...form, slug: form.slug || form.name.toLowerCase().replace(/\s+/g, "-") });
      showToast("Category saved", "success");
      setOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save category", "error");
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteCategory(id);
      showToast("Category removed", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to remove category", "error");
    }
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-5">
        <p className="text-sm text-neutral-500">Manage the categories customers browse by.</p>
        <button onClick={openNew} className="btn btn-primary btn-sm"><Plus size={14} /> Add Category</button>
      </div>
      {loading && !loaded && (
        <p className="flex items-center justify-center gap-2 text-sm text-neutral-400 py-10"><Loader2 size={15} className="animate-spin" /> Loading categories...</p>
      )}
      {loaded && categories.length === 0 && (
        <div className="card p-10 text-center text-neutral-500">
          <FolderTree size={28} className="mx-auto text-neutral-300 mb-2" />
          <p className="font-medium">No categories yet</p>
          <p className="text-sm mt-1">Add your first category to start organizing products.</p>
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((c) => (
          <div key={c.id} className="card p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                {renderCategoryIcon(c.icon, c.name)}
                <div>
                  <p className="font-medium text-sm">{c.name}</p>
                  <p className="text-xs text-neutral-400">{products.filter((p) => p.categoryId === c.id).length} products</p>
                </div>
              </div>
              <span className={`badge ${c.active ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-500"}`}>{c.active ? "Active" : "Hidden"}</span>
            </div>
            <p className="text-xs text-neutral-500 mt-2 line-clamp-2">{c.description}</p>
            <div className="flex gap-2 mt-3">
              <button onClick={() => openEdit(c)} className="btn btn-outline btn-sm flex-1"><Pencil size={12} /> Edit</button>
              <button
                onClick={() => {
                  if (!confirm(`Delete category \"${c.name}\"? This cannot be undone.`)) return;
                  handleDelete(c.id);
                }}
                aria-label={`Delete ${c.name}`}
                className="p-2 text-neutral-400 hover:text-rose-500"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={form.name ? "Edit Category" : "New Category"}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="field-label">Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="field-label">Icon (URL or emoji)</label>
              <div className="flex items-center gap-2">
                <input
                  value={form.icon}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })}
                  placeholder="https://example.com/icon.png or emoji"
                  className="input"
                />
                <button type="button" onClick={() => setMediaOpen(true)} className="btn btn-outline btn-sm">Choose</button>
              </div>
            </div>
          </div>
          <div>
            <label className="field-label">Description</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="textarea" rows={2} />
          </div>
          <div className="flex items-center justify-between">
            <label className="field-label mb-0">Active</label>
            <Toggle on={form.active} onChange={(v) => setForm({ ...form, active: v })} />
          </div>
          <button onClick={save} className="btn btn-primary w-full">Save Category</button>
        </div>
      </Modal>
      <MediaPickerModal
        open={mediaOpen}
        onClose={() => setMediaOpen(false)}
        onSelect={(url) => {
          setForm((f) => ({ ...f, icon: url }));
          setMediaOpen(false);
        }}
        folder="general"
      />
    </div>
  );
}
