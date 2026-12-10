export function ScreenHeader({ title }: { title: string }) {
    return (
        <header className="mb-6">
            <h2 className="text-xl font-semibold leading-7">{title}</h2>
        </header>
    );
}
