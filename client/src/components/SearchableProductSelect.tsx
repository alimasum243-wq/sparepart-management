import { useEffect, useId, useMemo, useRef, useState } from "react";

type ProductOption = {
  id?: string | number;
  product_id?: string | number;
  product_name: string;
  sku?: string | null;
  stock_qty?: number | string;
  unit?: string | null;
};

type Props = {
  products: ProductOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  emptyLabel?: string;
};

export default function SearchableProductSelect({
  products,
  value,
  onChange,
  placeholder = "Cari nama barang atau SKU…",
  required = false,
  disabled = false,
  emptyLabel = "Produk tidak ditemukan",
}: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = products.find((product) => String(product.id ?? product.product_id) === value);
  const selectedLabel = selected
    ? `${selected.sku ? `${selected.sku} · ` : ""}${selected.product_name}`
    : "";
  const [query, setQuery] = useState(selectedLabel);
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) setQuery(selectedLabel);
  }, [selectedLabel, open]);

  useEffect(() => {
    inputRef.current?.setCustomValidity("");
  }, [value]);

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    if (!term || term === selectedLabel.toLocaleLowerCase("id-ID")) return products.slice(0, 30);
    return products
      .filter((product) =>
        `${product.sku ?? ""} ${product.product_name}`.toLocaleLowerCase("id-ID").includes(term),
      )
      .slice(0, 30);
  }, [products, query, selectedLabel]);

  useEffect(() => { setHighlightedIndex(filtered.length ? 0 : -1); }, [filtered]);

  useEffect(() => {
    if (highlightedIndex >= 0) optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
  }, [highlightedIndex]);

  function choose(product: ProductOption) {
    onChange(String(product.id ?? product.product_id));
    setQuery(`${product.sku ? `${product.sku} · ` : ""}${product.product_name}`);
    setOpen(false);
    setHighlightedIndex(-1);
  }

  return (
    <div className="searchable-select">
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label="Cari produk berdasarkan nama atau SKU"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        value={query}
        placeholder={placeholder}
        required={required && !value}
        disabled={disabled}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          event.currentTarget.setCustomValidity("");
          setQuery(event.target.value);
          setOpen(true);
          if (value) onChange("");
        }}
        onInvalid={(event) => {
          if (required && !value) event.currentTarget.setCustomValidity("Pilih produk dari hasil pencarian.");
        }}
        onBlur={() => window.setTimeout(() => setOpen(false), 140)}
        onKeyDown={(event) => {
          if (event.key === "Escape") { setOpen(false); setHighlightedIndex(-1); }
          if (event.key === "ArrowDown" && open && filtered.length) {
            event.preventDefault();
            setHighlightedIndex((index) => Math.min(index + 1, filtered.length - 1));
          }
          if (event.key === "ArrowUp" && open && filtered.length) {
            event.preventDefault();
            setHighlightedIndex((index) => Math.max(index - 1, 0));
          }
          if (event.key === "Enter" && open && filtered.length) {
            event.preventDefault();
            choose(filtered[Math.max(0, highlightedIndex)]);
          }
        }}
      />
      {open && !disabled && (
        <div className="searchable-options" id={listId} role="listbox">
          {filtered.length ? filtered.map((product, index) => (
            <button
              type="button"
              role="option"
              aria-selected={String(product.id ?? product.product_id) === value}
              aria-current={index === highlightedIndex ? "true" : undefined}
              ref={(element) => { optionRefs.current[index] = element; }}
              key={String(product.id ?? product.product_id)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(product)}
            >
              <span>{product.product_name}</span>
              <small>
                {product.sku || "Tanpa SKU"}
                {product.stock_qty !== undefined
                  ? ` · Stok ${Number(product.stock_qty).toLocaleString("id-ID")} ${product.unit || "pcs"}`
                  : ""}
              </small>
            </button>
          )) : <p>{emptyLabel}</p>}
        </div>
      )}
    </div>
  );
}
