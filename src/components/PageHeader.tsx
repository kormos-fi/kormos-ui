interface PageHeaderProps {
  title: string
  subtitle: string
}

export const PageHeader = ({ title, subtitle }: PageHeaderProps) => {
  return (
    <div className="mb-6 flex flex-col items-center gap-2 text-center">
      <h1 className="text-2xl font-semibold text-white md:text-3xl">{title}</h1>
      <p className="text-base font-normal text-blue-500 md:text-xl">{subtitle}</p>
    </div>
  )
}
