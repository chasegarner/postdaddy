import {
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
  useColorModeValue,
} from "@chakra-ui/react";
import { flexRender, useReactTable } from "@tanstack/react-table";
import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";

interface Props<T> {
  table: ReturnType<typeof useReactTable<T>>;
  stickyHeaders?: boolean;
}

export function ReferralsTableBase<T>(props: Props<T>) {
  const { table, stickyHeaders } = props;
  const isDesktop = useIsDesktop();

  const borderColor = useColorModeValue("gray.200", "gray.700");

  return (
    <Table cursor="default" size="md" variant="simple">
      <Thead bgColor="inherit">
        {table.getHeaderGroups().map((headerGroup) => (
          <Tr bgColor="inherit" key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <Th
                _after={{
                  content: '""',
                  position: "absolute",
                  left: 0,
                  bottom: 0,
                  width: "100%",
                  borderBottom: "1px",
                  borderBottomColor: borderColor,
                }}
                bgColor="inherit"
                borderBottom={0}
                borderTop={0}
                key={header.id}
                position={stickyHeaders ? "sticky" : undefined}
                px={isDesktop ? 6 : 0}
                py={isDesktop ? 3 : 0}
                top={stickyHeaders ? "0" : undefined}
                zIndex={1}
                fontSize={"sm"}
              >
                {header.isPlaceholder
                  ? null
                  : flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
              </Th>
            ))}
          </Tr>
        ))}
      </Thead>
      <Tbody>
        {table.getRowModel().rows.map((row) => (
          <Tr
            key={row.id}
          >
            {row.getVisibleCells().map((cell) => (
              <Td key={cell.id} px={isDesktop ? 6 : 0} py={isDesktop ? 4 : 0}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </Td>
            ))}
          </Tr>
        ))}
      </Tbody>
    </Table>
  );
}
