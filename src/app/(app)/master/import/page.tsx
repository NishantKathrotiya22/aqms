import { DownloadIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { MASTER_DATA_EDITORS } from "@/lib/permissions";
import { importCsv } from "./actions";
import { ImportForm } from "./import-form";
import { IMPORTS, type ImportKind } from "./templates";

export const metadata = { title: "Import master data" };

export default async function ImportPage() {
  await requireUser(MASTER_DATA_EDITORS);
  return (
    <>
      <PageHeader title="Import master data" description="Upload master data as CSV (SOW Para B). Each row is validated; rows with errors are reported and skipped." />
      <div className="grid gap-6 lg:grid-cols-2">
        {(Object.keys(IMPORTS) as ImportKind[]).map((kind) => {
          const spec = IMPORTS[kind];
          return (
            <Card key={kind}>
              <CardHeader>
                <CardTitle>{spec.title}</CardTitle>
                <CardDescription>{spec.note}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-xs">
                  <span><span className="text-muted-foreground">Columns:</span> {spec.columns.join(", ")}</span>
                  <Button variant="ghost" size="sm" asChild>
                    <a href={`/api/master/template/${kind}`}><DownloadIcon /> Template</a>
                  </Button>
                </div>
                <ImportForm action={importCsv.bind(null, kind)} />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
