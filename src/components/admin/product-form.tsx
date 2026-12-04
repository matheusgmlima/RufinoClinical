"use client";

import { createProduct, updateProduct } from "@/app/actions/admin/catalog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { Tables } from "@/lib/supabase/database.types";

import { Checkbox, FormMessage, SelectField, TextAreaField } from "./fields";
import { useAdminForm } from "./use-admin-form";

type Product = Omit<Tables<"products">, "created_at" | "updated_at">;
type Category = { id: string; name: string };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-5 border-t border-line pt-5 first:border-t-0 first:pt-0">
      <legend className="float-left mb-1 text-sm font-semibold uppercase tracking-wide text-ink-muted">{title}</legend>
      {children}
    </fieldset>
  );
}

/** New product (name, category, brand) or the full edit form. Publishing has its own button. */
export function ProductForm({ product, categories }: { product?: Product; categories: Category[] }) {
  const action = product ? updateProduct.bind(null, product.id) : createProduct;
  const { state, errors, onSubmit, pending } = useAdminForm(action);

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <FormMessage state={state} />

      <Section title="Identificação">
        <Field id="name" label="Nome do produto" error={errors.name}>
          <Input id="name" defaultValue={product?.name} maxLength={120} required error={errors.name} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField id="category_id" label="Categoria" defaultValue={product?.category_id ?? ""} error={errors.category_id}>
            <option value="">Sem categoria</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
          <Field id="brand" label="Marca" error={errors.brand} optional>
            <Input id="brand" defaultValue={product?.brand ?? ""} maxLength={80} error={errors.brand} />
          </Field>
          <Field
            id="model_code"
            label="Código do fabricante"
            error={errors.model_code}
            hint="Ex.: 165A. Aparece como etiqueta na página do produto."
            optional
          >
            <Input id="model_code" defaultValue={product?.model_code ?? ""} maxLength={20} hint error={errors.model_code} />
          </Field>
        </div>
      </Section>

      {product ? (
        <>
          <Section title="Textos">
            <TextAreaField
              id="short_description"
              label="Resumo"
              hint="Aparece na lista de produtos."
              defaultValue={product.short_description ?? ""}
              maxLength={300}
              error={errors.short_description}
              optional
            />
            <TextAreaField
              id="description"
              label="Descrição"
              rows={6}
              defaultValue={product.description ?? ""}
              maxLength={10000}
              error={errors.description}
              optional
            />
            <TextAreaField
              id="indications"
              label="Indicações"
              rows={4}
              defaultValue={product.indications ?? ""}
              maxLength={5000}
              error={errors.indications}
              optional
            />
            <TextAreaField
              id="usage_instructions"
              label="Modo de uso"
              rows={4}
              defaultValue={product.usage_instructions ?? ""}
              maxLength={5000}
              error={errors.usage_instructions}
              optional
            />
            <Field id="anvisa_registration" label="Registro na Anvisa" error={errors.anvisa_registration} optional>
              <Input
                id="anvisa_registration"
                defaultValue={product.anvisa_registration ?? ""}
                maxLength={40}
                error={errors.anvisa_registration}
              />
            </Field>
          </Section>

          <details
            className="border-t border-line pt-5"
            open={!!(errors.slug || errors.seo_title || errors.seo_description || errors.position)}
          >
            <summary className="cursor-pointer text-sm font-semibold text-wine">Mais opções</summary>
            <div className="grid gap-5 pt-5">
              <Checkbox
                id="is_featured"
                label="Destacar na página inicial"
                defaultChecked={product.is_featured}
                error={errors.is_featured}
              />
              <Field id="position" label="Ordem na lista" error={errors.position} hint="Menor aparece primeiro.">
                <Input
                  id="position"
                  inputMode="numeric"
                  defaultValue={product.position}
                  className="max-w-32"
                  hint
                  error={errors.position}
                />
              </Field>
              <Field id="slug" label="Endereço na loja" error={errors.slug} hint={`/produtos/${product.slug}`}>
                <Input id="slug" defaultValue={product.slug} maxLength={120} autoComplete="off" hint error={errors.slug} />
              </Field>
              <Field id="seo_title" label="Título no Google" error={errors.seo_title} optional>
                <Input id="seo_title" defaultValue={product.seo_title ?? ""} maxLength={70} error={errors.seo_title} />
              </Field>
              <TextAreaField
                id="seo_description"
                label="Descrição no Google"
                rows={2}
                defaultValue={product.seo_description ?? ""}
                maxLength={160}
                error={errors.seo_description}
                optional
              />
            </div>
          </details>
        </>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Salvando..." : product ? "Salvar produto" : "Criar produto"}
      </Button>
    </form>
  );
}
