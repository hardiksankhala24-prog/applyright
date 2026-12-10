const items = Array.from(found.values());

for (let i = 0; i < items.length; i++) {
  const item = items[i];

  const { error } = await adminDb.from("discovered_items").upsert({
    source_name: source.name,
    title: item.title,
    source_url: item.url,
    notification_url: item.pdf,
    status: "needs_review",
    detected_at: new Date().toISOString()
  }, { onConflict: "source_url", ignoreDuplicates: true });

  if (error) {
    throw new Error("Database save failed: " + error.message);
  }

  row.discovered++;
}

row.discovered++;
      }
    } catch (e) {
      row.error = e instanceof Error ? e.message : "Unknown scanner error";
    }
    report.push(row);
  }
  return NextResponse.json({
    ok: true,
    scanned_at: new Date().toISOString(),
    note: "Detected links are stored in the review queue. They are not published automatically until checked.",
    report
  });
}
