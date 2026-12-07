'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import {
  ChevronRight,
  CornerDownRight,
  FolderTree,
  GripVertical,
  ImageOff,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useDialog } from '@/components/ui/DialogContext';
import { useServices } from '@/hooks/use-services';
import { LoadingBlock } from '@/components/ui/Spinner';
import type { Category, Subcategory } from '@dclub/types';
import { DeleteCategoryModal } from './DeleteCategoryModal';
import styles from './categories.module.css';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

export function CategoryList({ initialCategories }: { initialCategories: Category[] }) {
  const router = useRouter();
  const dialog = useDialog();
  const { categoryService } = useServices();

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [isMounted, setIsMounted] = useState(false);

  // Add subcategory modal state
  const [activeModalCategory, setActiveModalCategory] = useState<Category | null>(null);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');
  const [newSubcategorySlug, setNewSubcategorySlug] = useState('');
  const [isSubSlugTouched, setIsSubSlugTouched] = useState(false);
  const [subFormError, setSubFormError] = useState<string | null>(null);
  const [isSubmittingSub, setIsSubmittingSub] = useState(false);

  // Delete category modal state
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  useEffect(() => {
    if (!activeModalCategory) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmittingSub) {
        setActiveModalCategory(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModalCategory, isSubmittingSub]);

  const toggleExpand = (catId: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [catId]: !prev[catId],
    }));
  };

  const hasSubcategories = categories.some((c) => (c.subcategories?.length ?? 0) > 0);
  const allExpanded = hasSubcategories && categories.every((c) => !(c.subcategories?.length) || expandedCategories[c.id]);

  const handleToggleAll = () => {
    if (allExpanded) {
      setExpandedCategories({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const cat of categories) {
      if ((cat.subcategories?.length ?? 0) > 0) {
        next[cat.id] = true;
      }
    }
    setExpandedCategories(next);
  };

  const onDragEnd = async (result: DropResult) => {
    if (!result.destination) return;

    const sourceIndex = result.source.index;
    const destinationIndex = result.destination.index;
    if (sourceIndex === destinationIndex) return;

    const previousCategories = categories;
    const reordered = Array.from(categories);
    const [moved] = reordered.splice(sourceIndex, 1);
    reordered.splice(destinationIndex, 0, moved);

    const updatedCategories = reordered.map((item, index) => ({
      ...item,
      sort_order: index,
    }));

    setCategories(updatedCategories);

    try {
      const updates = updatedCategories.map((c) => ({ id: c.id, sort_order: c.sort_order }));
      await categoryService.reorderCategories(updates);
      router.refresh();
    } catch (err: any) {
      setCategories(previousCategories);
      dialog.error({
        title: 'Reorder failed',
        message: err?.message || 'Could not update category order',
      });
    }
  };

  const handleOpenAddSubcategory = (category: Category) => {
    setActiveModalCategory(category);
    setNewSubcategoryName('');
    setNewSubcategorySlug('');
    setIsSubSlugTouched(false);
    setSubFormError(null);
  };

  const handleCreateSubcategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModalCategory || !newSubcategoryName.trim() || isSubmittingSub) return;

    setIsSubmittingSub(true);
    setSubFormError(null);

    try {
      const slug = newSubcategorySlug.trim() || slugify(newSubcategoryName);
      const created = await categoryService.createSubcategory({
        categoryId: activeModalCategory.id,
        name: newSubcategoryName.trim(),
        slug,
      });

      const targetCategoryId = activeModalCategory.id;
      setCategories((prev) =>
        prev.map((c) =>
          c.id === targetCategoryId
            ? { ...c, subcategories: [...(c.subcategories || []), created] }
            : c
        )
      );

      setExpandedCategories((prev) => ({ ...prev, [targetCategoryId]: true }));
      setActiveModalCategory(null);
      router.refresh();
      dialog.success({
        title: 'Subcategory created',
        message: `Added "${created.name}" under ${activeModalCategory.name}`,
      });
    } catch (err: any) {
      setSubFormError(err?.message || 'Could not create subcategory');
    } finally {
      setIsSubmittingSub(false);
    }
  };

  const handleDeleteSubcategory = (sub: Subcategory, catId: string) => {
    dialog.confirm({
      title: 'Delete subcategory',
      message: `Delete "${sub.name}"? Products assigned to this subcategory will stay in the parent category.`,
      confirmText: 'Delete subcategory',
      onConfirm: async () => {
        try {
          await categoryService.deleteSubcategory(sub.id);
          setCategories((prev) =>
            prev.map((c) =>
              c.id === catId
                ? {
                    ...c,
                    subcategories: (c.subcategories || []).filter((s) => s.id !== sub.id),
                  }
                : c
            )
          );
          router.refresh();
          dialog.success({
            title: 'Subcategory deleted',
            message: `Removed "${sub.name}"`,
          });
        } catch (err: any) {
          dialog.error({
            title: 'Delete failed',
            message: err?.message || 'Could not delete subcategory',
          });
        }
      },
    });
  };

  const handleCategoryDeleted = (deletedId: string) => {
    const deletedName = deletingCategory?.name || 'Category';
    setCategories((prev) => prev.filter((c) => c.id !== deletedId));
    setDeletingCategory(null);
    router.refresh();
    dialog.success({
      title: 'Category deleted',
      message: `Removed "${deletedName}"`,
    });
  };

  const totalSubcategories = categories.reduce((sum, cat) => sum + (cat.subcategories?.length ?? 0), 0);

  if (!isMounted) {
    return <LoadingBlock text="Loading categories..." size="lg" minHeight="240px" />;
  }

  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.toolbarHint}>
          Drag rows by the handle to set storefront navigation priority
        </p>
        <div className={styles.toolbarRight}>
          <span className={styles.toolbarCount}>
            {categories.length} {categories.length === 1 ? 'category' : 'categories'} &middot; {totalSubcategories}{' '}
            {totalSubcategories === 1 ? 'subcategory' : 'subcategories'}
          </span>
          {hasSubcategories && (
            <button type="button" className="btn btn-outline" onClick={handleToggleAll}>
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th style={{ width: '40px' }} aria-label="Reorder" />
                <th>Category</th>
                <th>Slug</th>
                <th>Products</th>
                <th>Hero banner</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>

            <DragDropContext onDragEnd={onDragEnd}>
              <Droppable droppableId="categories-list">
                {(provided) => (
                  <tbody {...provided.droppableProps} ref={provided.innerRef}>
                    {categories.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={styles.emptyState}>
                          <div className={styles.emptyStateIcon}>
                            <FolderTree size={18} strokeWidth={1.5} />
                          </div>
                          <h2 className={styles.emptyStateTitle}>No categories yet</h2>
                          <p className={styles.emptyStateText}>
                            Create your first category to structure the storefront catalog
                          </p>
                          <Link href="/categories/new" className="btn btn-primary">
                            <Plus size={14} strokeWidth={1.5} />
                            <span>Add category</span>
                          </Link>
                        </td>
                      </tr>
                    ) : (
                      categories.map((category, index) => {
                        const isExpanded = Boolean(expandedCategories[category.id]);
                        const subcategories = category.subcategories || [];
                        const productCount = category.productCount ?? 0;

                        return (
                          <React.Fragment key={category.id}>
                            <Draggable draggableId={category.id} index={index}>
                              {(dragProvided, snapshot) => (
                                <tr
                                  ref={dragProvided.innerRef}
                                  {...dragProvided.draggableProps}
                                  className={`${styles.categoryRow} ${
                                    snapshot.isDragging ? styles.categoryRowDragging : ''
                                  } ${isExpanded && subcategories.length > 0 ? styles.categoryRowExpanded : ''}`}
                                  style={{
                                    display: 'table-row',
                                    ...dragProvided.draggableProps.style,
                                  }}
                                >
                                  <td className={styles.dragCell}>
                                    <div
                                      className={styles.dragHandle}
                                      {...dragProvided.dragHandleProps}
                                      title="Drag to reorder category"
                                      aria-label={`Reorder ${category.name}`}
                                    >
                                      <GripVertical size={16} strokeWidth={1.5} />
                                    </div>
                                  </td>

                                  <td>
                                    <div className={styles.categoryMain}>
                                      <button
                                        type="button"
                                        className={styles.expandBtn}
                                        onClick={() => toggleExpand(category.id)}
                                        aria-expanded={isExpanded}
                                        aria-label={isExpanded ? `Collapse ${category.name}` : `Expand ${category.name}`}
                                        title={isExpanded ? 'Collapse subcategories' : 'Expand subcategories'}
                                      >
                                        <ChevronRight
                                          size={16}
                                          strokeWidth={1.5}
                                          className={`${styles.chevron} ${isExpanded ? styles.chevronExpanded : ''}`}
                                        />
                                      </button>

                                      {category.image_url ? (
                                        <img
                                          src={category.image_url}
                                          alt=""
                                          className={styles.thumb}
                                        />
                                      ) : (
                                        <div className={styles.thumbPlaceholder} aria-hidden="true">
                                          <ImageOff size={14} strokeWidth={1.5} />
                                        </div>
                                      )}

                                      <div className={styles.categoryTitleGroup}>
                                        <div className={styles.categoryTitleRow}>
                                          <span className={styles.categoryName}>{category.name}</span>
                                          <span className={styles.countMeta}>
                                            {subcategories.length}{' '}
                                            {subcategories.length === 1 ? 'subcategory' : 'subcategories'}
                                          </span>
                                        </div>
                                        {(category.description) && (
                                          <div className={styles.categoryDesc}>
                                            {category.description}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </td>

                                  <td>
                                    <span className={styles.slugToken}>{category.slug}</span>
                                  </td>

                                  <td className={styles.numericCell}>{productCount}</td>

                                  <td>
                                    {category.image_url ? (
                                      <span className={`${styles.statusBadge} ${styles.statusReady}`}>
                                        Image uploaded
                                      </span>
                                    ) : (
                                      <span className={styles.statusEmpty}>No image</span>
                                    )}
                                  </td>

                                  <td style={{ textAlign: 'right' }}>
                                    <div className={styles.rowActions}>
                                      <button
                                        type="button"
                                        className={styles.actionBtn}
                                        onClick={() => handleOpenAddSubcategory(category)}
                                      >
                                        <Plus size={14} strokeWidth={1.5} />
                                        <span>Subcategory</span>
                                      </button>
                                      <Link href={`/categories/${category.id}/edit`} className={styles.actionBtn}>
                                        <Pencil size={14} strokeWidth={1.5} />
                                        <span>Edit</span>
                                      </Link>
                                      <button
                                        type="button"
                                        className={styles.dangerActionBtn}
                                        onClick={() => setDeletingCategory(category)}
                                        aria-label={`Delete ${category.name}`}
                                      >
                                        <Trash2 size={14} strokeWidth={1.5} />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Draggable>

                            {isExpanded &&
                              subcategories.map((sub) => (
                                <tr key={sub.id} className={styles.subcategoryRow}>
                                  <td />
                                  <td className={styles.subcategoryCell}>
                                    <div className={styles.subcategoryMain}>
                                      <CornerDownRight size={14} strokeWidth={1.5} className={styles.subcategoryIcon} />
                                      <span className={styles.subcategoryName}>{sub.name}</span>
                                      {sub.description && (
                                        <span className={styles.subcategoryDesc}>{sub.description}</span>
                                      )}
                                    </div>
                                  </td>
                                  <td>
                                    <span className={styles.slugToken}>{sub.slug}</span>
                                  </td>
                                  <td className={styles.numericCell}>{sub.productCount ?? 0}</td>
                                  <td>
                                    <span className={styles.subcategoryTag}>Subcategory</span>
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    <div className={styles.rowActions}>
                                      <button
                                        type="button"
                                        className={styles.dangerActionBtn}
                                        onClick={() => handleDeleteSubcategory(sub, category.id)}
                                        aria-label={`Delete subcategory ${sub.name}`}
                                      >
                                        <Trash2 size={14} strokeWidth={1.5} />
                                        <span>Delete</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                          </React.Fragment>
                        );
                      })
                    )}
                    {provided.placeholder}
                  </tbody>
                )}
              </Droppable>
            </DragDropContext>
          </table>
        </div>
      </div>

      {/* Quick Add Subcategory Modal */}
      {activeModalCategory && (
        <div
          className={styles.modalBackdrop}
          onClick={() => !isSubmittingSub && setActiveModalCategory(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-subcategory-title"
        >
          <div className={styles.modalPanel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 id="add-subcategory-title" className={styles.modalTitle}>
                Add subcategory to {activeModalCategory.name}
              </h2>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setActiveModalCategory(null)}
                disabled={isSubmittingSub}
                aria-label="Close modal"
              >
                <X size={16} strokeWidth={1.5} />
              </button>
            </div>

            <form onSubmit={handleCreateSubcategory}>
              <div className={styles.modalBody}>
                <div>
                  <label className="form-label" htmlFor="subcategory-name-input">
                    Subcategory name *
                  </label>
                  <input
                    id="subcategory-name-input"
                    type="text"
                    value={newSubcategoryName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setNewSubcategoryName(nextName);
                      if (!isSubSlugTouched) {
                        setNewSubcategorySlug(slugify(nextName));
                      }
                    }}
                    className="form-input"
                    required
                    placeholder="Seamless Bras"
                    autoFocus
                    disabled={isSubmittingSub}
                  />
                </div>

                <div>
                  <label className="form-label" htmlFor="subcategory-slug-input">
                    Slug
                  </label>
                  <input
                    id="subcategory-slug-input"
                    type="text"
                    value={newSubcategorySlug}
                    onChange={(e) => {
                      setIsSubSlugTouched(true);
                      setNewSubcategorySlug(e.target.value);
                    }}
                    className="form-input"
                    placeholder="seamless-bras"
                    disabled={isSubmittingSub}
                  />
                </div>

                {subFormError && <div className={styles.modalError}>{subFormError}</div>}
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setActiveModalCategory(null)}
                  disabled={isSubmittingSub}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSubmittingSub || !newSubcategoryName.trim()}
                >
                  {isSubmittingSub ? 'Creating...' : 'Create subcategory'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation Modal */}
      <DeleteCategoryModal
        category={deletingCategory}
        onClose={() => setDeletingCategory(null)}
        onDeleted={handleCategoryDeleted}
      />
    </>
  );
}
