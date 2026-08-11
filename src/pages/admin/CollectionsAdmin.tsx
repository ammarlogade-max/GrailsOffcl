import { useEffect, useState } from "react";
import { ImagePlus, Plus, Pencil, Trash2, Save, Loader2, Tags, X, Search } from "lucide-react";
import { useCatalogStore } from "../../store/catalogStore";
import { useToastStore } from "../../store/toastStore";
import Modal from "../../components/ui/Modal";
import Toggle from "../../components/ui/Toggle";
import ProductImage from "../../components/customer/ProductImage";
import MediaPickerModal from "../../components/admin/MediaPickerModal";
import type { Collection } from "../../data/types";

const blank: Collection = {
  id: "", name: "", slug: "", description: "", sectionTitle: "",
  showOnHomepage: false, homepageSortOrder: 0, productIds: [], active: true,
  collectionType: "MANUAL", collectionRule: null, autoProductLimit: 20,
};

const ruleLabels: Record<NonNullable<Collection["collectionRule"]>, string> = {
  NEW_ARRIVALS: "New Arrivals",
  UNDER_4999: "Under Rs. 4,999",
  JORDAN_ESSENTIALS: "Jordan Essentials",
  TRENDING: "Trending Now",
};

export default function CollectionsAdmin() {
  const { collections, products, upsertCollection, deleteCollection, loading, loaded } = useCatalogStore();
  const showToast = useToastStore((s) => s.show);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<Collection | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const original = collections.find((c) => c.id === editing);

  useEffect(() => {
    setForm(original ? { ...original } : null);
    setProductSearch("");
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  function openNew() {
    setEditing("__new__");
    setForm({ ...blank, id: `col-${Date.now()}` });
  }

  async function handleDelete(id: string) {
    try {
      await deleteCollection(id);
      showToast("Collection removed", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to remove collection", "error");
    }
  }

  async function save() {
    if (!form) return;
    if (!form.name) {
      showToast("Collection name is required", "error");
      return;
    }
    if (form.collectionType === "AUTO" && !form.collectionRule) {
      showToast("Choose an automatic collection rule", "error");
      return;
    }
    setSaving(true);
    try {
      await upsertCollection({ ...form, slug: form.slug || form.name.toLowerCase().replace(/\s+/g, "-") });
      showToast("Collection saved", "success");
      setEditing(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save collection", "error");
    } finally {
      setSaving(false);
    }
  }

  function toggleProduct(productId: string) {
    if (!form) return;
    if (form.collectionType === "AUTO") return;
    const selected = form.productIds.includes(productId);
    setForm({ ...form, productIds: selected ? form.productIds.filter((id) => id !== productId) : [...form.productIds, productId] });
  }

  const selectedProducts = form ? form.productIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) : [];
  const filteredProducts = products.filter((p) => {
    const query = productSearch.trim().toLowerCase();
    if (!query) return true;
    return p.name.toLowerCase().includes(query) || p.brand.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query);
  });

  return (
    <div>
      <div className="flex justify-between items-center mb-5">
        <p className="text-sm text-neutral-500">Curated product groups shown on the homepage or as landing pages.</p>
        <button onClick={openNew} className="btn btn-primary btn-sm"><Plus size={14} /> Add Collection</button>
      </div>
      {loading && !loaded && (
        <p className="flex items-center justify-center gap-2 text-sm text-neutral-400 py-10"><Loader2 size={15} className="animate-spin" /> Loading collections...</p>
      )}
      {loaded && collections.length === 0 && (
        <div className="card p-10 text-center text-neutral-500">
          <Tags size={28} className="mx-auto text-neutral-300 mb-2" />
          <p className="font-medium">No collections yet</p>
          <p className="text-sm mt-1">Group products into a collection to feature them on the homepage.</p>
        </div>
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {collections.map((c) => (
          <div key={c.id} className="card overflow-hidden">
            <div className="h-28 bg-neutral-100">{c.bannerPhoto && <ProductImage src={c.bannerPhoto} alt={c.name} />}</div>
            <div className="p-4">
              <div className="flex justify-between items-start">
                <p className="font-medium text-sm">{c.name}</p>
                <span className={`badge ${c.active ? "bg-green-100 text-green-700" : "bg-neutral-100 text-neutral-500"}`}>{c.active ? "Active" : "Hidden"}</span>
              </div>
              <p className="text-xs text-neutral-400 mt-1">{c.productIds.length} products · {c.showOnHomepage ? "On homepage" : "Not on homepage"}</p>
              <div className="flex gap-2 mt-3">
                <button onClick={() => setEditing(c.id)} className="btn btn-outline btn-sm flex-1"><Pencil size={12} /> Edit</button>
                <button
                  onClick={() => {
                    if (!confirm(`Delete collection "${c.name}"? This cannot be undone.`)) return;
                    handleDelete(c.id);
                  }}
                  aria-label={`Delete ${c.name}`}
                  className="p-2 text-neutral-400 hover:text-rose-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setEditing(null)} title={form?.name || "New Collection"} size="lg">
        {form && (
          <div className="space-y-4">
            <div>
              <label className="field-label">Collection Banner Image</label>
              <div className="grid sm:grid-cols-[180px_1fr] gap-3">
                <button
                  type="button"
                  onClick={() => setMediaPickerOpen(true)}
                  className="aspect-[16/10] rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 hover:border-[var(--color-primary)] relative group"
                  title="Choose from Media Library"
                >
                  {form.bannerPhoto ? (
                    <ProductImage src={form.bannerPhoto} alt={form.name || "Collection banner"} />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-neutral-400">
                      <ImagePlus size={22} />
                      <span className="text-xs font-medium">Add Image</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <ImagePlus size={18} className="text-white" />
                  </div>
                </button>
                <div className="space-y-2">
                  <input
                    value={form.bannerPhoto || ""}
                    onChange={(e) => setForm({ ...form, bannerPhoto: e.target.value || undefined })}
                    className="input"
                    placeholder="Image URL, or choose/upload from Media Library"
                  />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setMediaPickerOpen(true)} className="btn btn-outline btn-sm">
                      <ImagePlus size={14} /> Choose / Upload
                    </button>
                    {form.bannerPhoto && (
                      <button type="button" onClick={() => setForm({ ...form, bannerPhoto: undefined })} className="btn btn-outline btn-sm">
                        <X size={14} /> Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div>
              <label className="field-label">Collection Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" />
            </div>
            <div>
              <label className="field-label">Homepage Section Title</label>
              <input value={form.sectionTitle} onChange={(e) => setForm({ ...form, sectionTitle: e.target.value })} className="input" />
            </div>
            <div className="flex items-center justify-between">
              <label className="field-label mb-0">Show on Homepage</label>
              <Toggle on={form.showOnHomepage} onChange={(v) => setForm({ ...form, showOnHomepage: v })} />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="field-label">Collection Type</label>
                <select
                  value={form.collectionType}
                  onChange={(e) => {
                    const collectionType = e.target.value as Collection["collectionType"];
                    setForm({
                      ...form,
                      collectionType,
                      collectionRule: collectionType === "MANUAL" ? null : form.collectionRule || "NEW_ARRIVALS",
                    });
                  }}
                  className="select"
                >
                  <option value="MANUAL">Manual</option>
                  <option value="AUTO">Automatic</option>
                </select>
              </div>
              {form.collectionType === "AUTO" && (
                <div>
                  <label className="field-label">Current Rule</label>
                  <select
                    value={form.collectionRule || "NEW_ARRIVALS"}
                    onChange={(e) => setForm({ ...form, collectionRule: e.target.value as NonNullable<Collection["collectionRule"]> })}
                    className="select"
                  >
                    {Object.entries(ruleLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            {form.collectionType === "AUTO" && (
              <div>
                <label className="field-label">Product Limit</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={form.autoProductLimit}
                  onChange={(e) => setForm({ ...form, autoProductLimit: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })}
                  className="input"
                />
              </div>
            )}
            {form.collectionType === "AUTO" ? (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="field-label mb-0">Preview Products</label>
                  <span className="text-xs text-neutral-500">{form.productIds.length} matching products</span>
                </div>
                <p className="text-xs text-neutral-500 mb-3">Products are automatically managed by rules.</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-64 overflow-y-auto">
                  {selectedProducts.map((p) => (
                    <div key={p!.id} className="aspect-square rounded-lg overflow-hidden border border-neutral-200 relative" title={p!.name}>
                      <ProductImage src={p!.images[0]} alt={p!.name} />
                    </div>
                  ))}
                  {selectedProducts.length === 0 && (
                    <div className="col-span-full text-sm text-neutral-500 border border-dashed border-neutral-200 rounded-lg p-4 text-center">
                      No products currently match this rule.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="field-label mb-0">Selected Products ({form.productIds.length})</label>
                  <span className="text-xs text-neutral-500">Add or remove products anytime</span>
                </div>
                {selectedProducts.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {selectedProducts.map((p) => (
                      <button
                        key={p!.id}
                        type="button"
                        onClick={() => toggleProduct(p!.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs hover:border-rose-300 hover:text-rose-600"
                      >
                        {p!.name}
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                )}
                <div>
                  <label className="field-label">Add Products</label>
                  <div className="relative mb-2">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                    <input
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="input input-icon-left"
                      placeholder="Search products by name, brand or SKU"
                    />
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-64 overflow-y-auto">
                    {filteredProducts.map((p) => {
                      const selected = form.productIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleProduct(p.id)}
                          className={`aspect-square rounded-lg overflow-hidden border-2 relative ${selected ? "border-[var(--color-primary)]" : "border-neutral-200"}`}
                          title={p.name}
                        >
                          <ProductImage src={p.images[0]} alt={p.name} />
                          {selected && <div className="absolute inset-0 bg-[var(--color-primary)]/20" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            <button onClick={save} disabled={saving} className="btn btn-primary w-full"><Save size={14} /> {saving ? "Saving..." : "Save Collection"}</button>
            <MediaPickerModal
              open={mediaPickerOpen}
              onClose={() => setMediaPickerOpen(false)}
              folder="banners"
              onSelect={(url) => setForm({ ...form, bannerPhoto: url })}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
