# Guidelines for Reddit index model changes

## Before Making Changes

Ensure that the objects being retrieved are managed by code that ensures old
versions are re-indexed if their current version is less than the latest version
constant (eg: `SubredditMetadataHandler::get_raw_metadata`,
`SubredditMetadataHandler::batch_get_metadata`).

## Adding Data Fields

Two separate changesets are required to ensure that the indexing code is ready
for application code changes.

### First Change

The first change should update all **indexing** and **model** code, that is,
code that models and adds new attributes to the index. Also, increment the
current version number in the relevant indexing row to the current version + 1.

Push the first change all the way through the release pipeline.

### Second Change

The second change should include the new **application** code (ie: code that
uses the new attributes) along with incrementing the minimum acceptable index
row version constant (eg: `LATEST_SUBREDDIT_METADATA_ROW_VERSION`).

## Removing Data Fields

Again, two changesets are required to ensure that application errors don't occur
when making the model change.

### First Change

The first change should update the **application** code. Remove any references
the the data field(s) being deprecated.

Push the first change all the way through the release pipeline.

### Second Change

The second change should update all of the **indexing** and **model** code.
Remove the datafields from the model and the indexing routine, then update the
current version for newly indexed objects.

You can also update the minimum acceptable index row version constant since
application level changes have already been made.
