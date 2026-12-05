import React, { useMemo, useState } from "react";
import { IonIcon } from "@ionic/react";
import { chevronDownOutline, chevronForwardOutline } from "ionicons/icons";
import { Baby, Dumbbell, Gem, Heart, Shirt, Sparkles, Users, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useCategories } from "./SectionHook";
import { useCollections } from "../../../../../Services/siteContent";

const NewBadge = ({ small = false }) => (
  <span className={`mm-new-badge${small ? " mm-new-badge--small" : ""}`}>New</span>
);

const CategoryNavigation = () => {
  const { data, loading } = useCategories();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [activeDepartment, setActiveDepartment] = useState(null);
  const { collections } = useCollections(open);

  // Real "new" flags from the server: an item added recently that customers can buy.
  const { newByCollection, newByCategory, newBySubcategory } = useMemo(() => {
    const byCollection = {};
    const byCategory = new Map();
    const bySubcategory = new Map();
    (collections || []).forEach((collection) => {
      byCollection[collection.key] = Boolean(collection.is_new);
      (collection.categories || []).forEach((category) => {
        if (category.new_count > 0) byCategory.set(category.id, true);
        (category.subcategories || []).forEach((sub) => {
          if (sub.new_count > 0) bySubcategory.set(sub.id, true);
        });
      });
    });
    return { newByCollection: byCollection, newByCategory: byCategory, newBySubcategory: bySubcategory };
  }, [collections]);

  const departments = useMemo(() => {
    const section =
      data?.sections?.find((item) =>
        ["inorganic", "departmental", "general"].includes(item?.name?.toLowerCase())
      ) || data?.sections?.[0];

    return section?.departments || [];
  }, [data]);

  const goToCategory = (categoryId) => {
    setOpen(false);
    navigate(categoryId ? `/filter-category?category=${categoryId}` : "/filter-category");
  };

  const quickLinks = [
    { key: "women", label: "Women", icon: Shirt, terms: ["women", "fashion"] },
    { key: "men", label: "Men", icon: Users, terms: ["men", "fashion"] },
    { key: "children", label: "Children", icon: Baby, terms: ["children", "kids"] },
    { key: "sports", label: "Sports", icon: Dumbbell, terms: ["sport", "outdoor"] },
    { key: "unisex", label: "Unisex", icon: Sparkles, terms: ["unisex"] },
  ];

  const activateQuickLink = (terms) => {
    const match = departments.find((department) =>
      terms.some((term) => department.name?.toLowerCase().includes(term))
    );
    setActiveDepartment(match?.id || null);
    setOpen(true);
  };

  return (
    <div className="mm-category-nav">
      <div className="mm-container">
        <div className="mm-category-nav-inner">
          <button
            type="button"
            className={`mm-category-trigger primary-button ${open ? "is-open" : ""}`}
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            <span className="mm-category-trigger-icon">☰</span>
            <span>Browse categories</span>
            <IonIcon icon={chevronDownOutline} />
          </button>

          <nav className="mm-category-links" aria-label="Product categories">
            {quickLinks.map(({ key, label, icon: Icon, terms }) => (
              <button type="button" key={label} onClick={() => activateQuickLink(terms)} className="mm-category-link">
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
                {newByCollection[key] && <NewBadge small />}
              </button>
            ))}
            {departments.slice(0, 2).map((department) => (
              <button
                type="button"
                key={department.id}
                onClick={() => {
                  setActiveDepartment(department.id);
                  setOpen(true);
                }}
                className="mm-category-link"
              >
                {department.name}
              </button>
            ))}
          </nav>
        </div>

        {open && (
          <div className="mm-category-panel" role="dialog" aria-label="Browse categories">
            <div className="mm-category-panel-head">
              <div>
                <strong>Shop by category</strong>
                <span>Explore the marketplace by department.</span>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close categories"><X size={20} /></button>
            </div>

            {loading ? (
              <div className="mm-category-loading">Loading categories…</div>
            ) : (
              <div className="mm-category-panel-grid">
                <aside className="mm-department-list" aria-label="Departments">
                  {departments.map((department) => (
                    <button
                      type="button"
                      key={department.id}
                      className={activeDepartment === department.id ? "active" : ""}
                      onMouseEnter={() => setActiveDepartment(department.id)}
                      onFocus={() => setActiveDepartment(department.id)}
                      onClick={() => {
                        setActiveDepartment(department.id);
                        if (!department.categories?.length) navigate("/filter-category");
                      }}
                    >
                      <span className="flex items-center gap-2"><Gem size={16} strokeWidth={1.8} aria-hidden="true" />{department.name}
                        {(department.categories || []).some((category) => newByCategory.get(category.id)) && <NewBadge small />}
                      </span>
                      <IonIcon icon={chevronForwardOutline} />
                    </button>
                  ))}
                </aside>

                <div className="mm-category-results">
                  {(departments.find((item) => item.id === activeDepartment) || departments[0])?.categories?.map((category) => (
                    <section key={category.id} className="mm-category-column">
                      <button type="button" onClick={() => goToCategory(category.id)} className="mm-category-title flex items-center gap-2">
                        <Heart size={14} strokeWidth={1.8} aria-hidden="true" />
                        {category.name}
                        {newByCategory.get(category.id) && <NewBadge small />}
                      </button>
                      <ul>
                        {(category.subcategories || []).slice(0, 8).map((subcategory) => (
                          <li key={subcategory.id}>
                            <button type="button" onClick={() => {
                              setOpen(false);
                              navigate(`/subcategory/${subcategory.id}/products`);
                            }}>
                              {subcategory.name}
                              {newBySubcategory.get(subcategory.id) && <NewBadge small />}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default CategoryNavigation;
