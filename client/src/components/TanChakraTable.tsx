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
import { useIsDesktop } from "../hooks/desktop";

interface Props<T> {
  table: ReturnType<typeof useReactTable<T>>;
  stickyHeaders?: boolean;
}

export function TanChakraTable<T>(props: Props<T>) {
  const { table, stickyHeaders } = props;
  const isDesktop = useIsDesktop();

  const selectedRowBackgroundColor = useColorModeValue("gray.200", "gray.600");
  const hoverRowBackgroundColor = useColorModeValue("gray.50", "gray.700");
  const borderColor = useColorModeValue("gray.200", "gray.700");

  return (
    <Table cursor="default" size="sm" userSelect="none" variant="unstyled">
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
                px={isDesktop ? 4 : 0}
                py={isDesktop ? 2 : 0}
                top={stickyHeaders ? "0" : undefined}
                zIndex={1}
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
            _hover={{
              backgroundColor:
                row.getIsSelected() === true
                  ? selectedRowBackgroundColor
                  : hoverRowBackgroundColor,
            }}
            backgroundColor={
              row.getIsSelected() === true
                ? selectedRowBackgroundColor
                : "inherit"
            }
            borderBottom={isDesktop ? "1px" : undefined}
            borderBottomColor={borderColor}
            key={row.id}
            onClick={(e) => {
              e.stopPropagation();
              if (!row.getIsSelected()) {
                row.toggleSelected(true);
              }
            }}
          >
            {row.getVisibleCells().map((cell) => (
              <Td key={cell.id} px={isDesktop ? 4 : 0} py={isDesktop ? 2 : 0}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </Td>
            ))}
          </Tr>
        ))}
      </Tbody>
    </Table>
  );
}
